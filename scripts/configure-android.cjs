const fs = require('fs');
const path = require('path');

// 0. Strip unused chat attachments (public/assets/aistudio ~90MB of videos/screenshots) so APK stays tiny & installs reliably
for (const bloatDir of [
  path.join('dist', 'assets', 'aistudio'),
  path.join('android', 'app', 'src', 'main', 'assets', 'public', 'assets', 'aistudio'),
]) {
  if (fs.existsSync(bloatDir)) {
    fs.rmSync(bloatDir, { recursive: true, force: true });
    console.log(`Removed unused attachment bloat from ${bloatDir}`);
  }
}

// 1. Update AndroidManifest.xml with Mic, Call, Contacts, Camera, Overlay, Battery Exemption, Boot, Assist & Foreground Service
const manifestPath = path.join('android', 'app', 'src', 'main', 'AndroidManifest.xml');
let manifest = fs.readFileSync(manifestPath, 'utf8');

const permissions = [
  '<uses-permission android:name="android.permission.RECORD_AUDIO" />',
  '<uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />',
  '<uses-permission android:name="android.permission.CAMERA" />',
  '<uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />',
  '<uses-permission android:name="android.permission.ACCESS_WIFI_STATE" />',
  '<uses-permission android:name="android.permission.CHANGE_WIFI_STATE" />',
  '<uses-permission android:name="android.permission.ACCESS_NOTIFICATION_POLICY" />',
  '<uses-permission android:name="android.permission.WRITE_SETTINGS" />',
  '<uses-permission android:name="android.permission.BLUETOOTH" android:maxSdkVersion="30" />',
  '<uses-permission android:name="android.permission.BLUETOOTH_ADMIN" android:maxSdkVersion="30" />',
  '<uses-permission android:name="android.permission.BLUETOOTH_CONNECT" />',
  '<uses-permission android:name="android.permission.CALL_PHONE" />',
  '<uses-permission android:name="android.permission.READ_PHONE_STATE" />',
  '<uses-permission android:name="android.permission.ANSWER_PHONE_CALLS" />',
  '<uses-permission android:name="android.permission.READ_CALL_LOG" />',
  '<uses-permission android:name="android.permission.READ_CONTACTS" />',
  '<uses-permission android:name="android.permission.WAKE_LOCK" />',
  '<uses-permission android:name="android.permission.FOREGROUND_SERVICE" />',
  '<uses-permission android:name="android.permission.FOREGROUND_SERVICE_MICROPHONE" />',
  '<uses-permission android:name="android.permission.FOREGROUND_SERVICE_MEDIA_PROJECTION" />',
  '<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />',
  '<uses-permission android:name="android.permission.SYSTEM_ALERT_WINDOW" />',
  '<uses-permission android:name="android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS" />',
  '<uses-permission android:name="android.permission.RECEIVE_BOOT_COMPLETED" />',
  '<uses-permission android:name="com.android.alarm.permission.SET_ALARM" />',
  '<uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM" />',
];

for (const perm of permissions) {
  if (!manifest.includes(perm)) {
    manifest = manifest.replace('<application', `${perm}\n    <application`);
  }
}

// Ensure MainActivity supports lock-screen wake-up & singleTask launch without duplicating existing attributes
manifest = manifest.replace(
  /(<activity[^>]*android:name="[^"]*MainActivity"[^>]*)(>)/,
  (match, openTag, closeBracket) => {
    let additions = '';
    if (!/android:launchMode=/.test(openTag)) {
      additions += '\n            android:launchMode="singleTask"';
    }
    if (!/android:showWhenLocked=/.test(openTag)) {
      additions += '\n            android:showWhenLocked="false"';
    }
    if (!/android:turnScreenOn=/.test(openTag)) {
      additions += '\n            android:turnScreenOn="false"';
    }
    if (!/android:screenOrientation=/.test(openTag)) {
      additions += '\n            android:screenOrientation="portrait"';
    }
    return `${openTag}${additions}${closeBracket}`;
  }
);

// Register MainActivity as a selectable Android Digital Assistant App (ACTION_ASSIST & VOICE_COMMAND)
if (!manifest.includes('android.intent.action.ASSIST')) {
  const assistFilter = [
    '            <intent-filter>',
    '                <action android:name="android.intent.action.ASSIST" />',
    '                <category android:name="android.intent.category.DEFAULT" />',
    '            </intent-filter>',
    '            <intent-filter>',
    '                <action android:name="android.intent.action.VOICE_COMMAND" />',
    '                <category android:name="android.intent.category.DEFAULT" />',
    '                <category android:name="android.intent.category.VOICE" />',
    '            </intent-filter>',
  ].join('\n');

  manifest = manifest.replace(
    /(<activity[^>]*android:name="[^"]*MainActivity"[\s\S]*?)(<\/activity>)/,
    `$1${assistFilter}\n        $2`
  );
}

if (!manifest.includes('JarvisBackgroundService')) {
  const serviceDecl = [
        '        <service',
        '            android:name=".JarvisBackgroundService"',
        '            android:enabled="true"',
        '            android:exported="false"',
        '            android:stopWithTask="false"',
        '            android:foregroundServiceType="microphone" />',
    '',
  ].join('\n');
  manifest = manifest.replace('</application>', `${serviceDecl}    </application>`);
}

if (!manifest.includes('JarvisScreenShareService')) {
  const screenSvcDecl = [
        '        <service',
        '            android:name=".JarvisScreenShareService"',
        '            android:enabled="true"',
        '            android:exported="false"',
        '            android:stopWithTask="false"',
        '            android:foregroundServiceType="mediaProjection" />',
    '',
  ].join('\n');
  manifest = manifest.replace('</application>', `${screenSvcDecl}    </application>`);
}

if (!manifest.includes('JarvisBootReceiver')) {
  const receiverDecl = [
    '        <receiver',
    '            android:name=".JarvisBootReceiver"',
    '            android:enabled="true"',
    '            android:exported="true">',
    '            <intent-filter>',
    '                <action android:name="android.intent.action.BOOT_COMPLETED" />',
    '                <action android:name="android.intent.action.QUICKBOOT_POWERON" />',
    '                <action android:name="android.intent.action.MY_PACKAGE_REPLACED" />',
    '                <action android:name="com.jarvis.assistant.RESTART_SERVICE" />',
    '                <action android:name="com.jarvis.assistant.REMINDER_TRIGGER" />',
    '            </intent-filter>',
    '        </receiver>',
    '',
  ].join('\n');
  manifest = manifest.replace('</application>', `${receiverDecl}    </application>`);
} else if (!manifest.includes('com.jarvis.assistant.REMINDER_TRIGGER')) {
  manifest = manifest.replace(
    '<action android:name="com.jarvis.assistant.RESTART_SERVICE" />',
    '<action android:name="com.jarvis.assistant.RESTART_SERVICE" />\n                <action android:name="com.jarvis.assistant.REMINDER_TRIGGER" />'
  );
}

if (!manifest.includes('JarvisAccessibilityService')) {
  const a11yDecl = [
    '        <service',
    '            android:name=".JarvisAccessibilityService"',
    '            android:permission="android.permission.BIND_ACCESSIBILITY_SERVICE"',
    '            android:label="JARVIS Direct Auto-Send"',
    '            android:exported="true">',
    '            <intent-filter>',
    '                <action android:name="android.accessibilityservice.AccessibilityService" />',
    '            </intent-filter>',
    '            <meta-data',
    '                android:name="android.accessibilityservice"',
    '                android:resource="@xml/jarvis_accessibility_config" />',
    '        </service>',
    '',
  ].join('\n');
  manifest = manifest.replace('</application>', `${a11yDecl}    </application>`);
}

if (!manifest.includes('JarvisNotificationListenerService')) {
  const notifDecl = [
    '        <service',
    '            android:name=".JarvisNotificationListenerService"',
    '            android:permission="android.permission.BIND_NOTIFICATION_LISTENER_SERVICE"',
    '            android:label="JARVIS Smart Notifications"',
    '            android:exported="true">',
    '            <intent-filter>',
    '                <action android:name="android.service.notification.NotificationListenerService" />',
    '            </intent-filter>',
    '        </service>',
    '',
  ].join('\n');
  manifest = manifest.replace('</application>', `${notifDecl}    </application>`);
}

if (!manifest.includes('JarvisWidgetProvider')) {
  const widgetDecl = [
    '        <receiver',
    '            android:name=".JarvisWidgetProvider"',
    '            android:label="J.A.R.V.I.S. Search &amp; Lens"',
    '            android:exported="true">',
    '            <intent-filter>',
    '                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />',
    '            </intent-filter>',
    '            <meta-data',
    '                android:name="android.appwidget.provider"',
    '                android:resource="@xml/jarvis_widget_info" />',
    '        </receiver>',
    '',
  ].join('\n');
  manifest = manifest.replace('</application>', `${widgetDecl}    </application>`);
}

// Replace or add <queries> block so Android 11+ can resolve ALL installed launcher apps (Insta, Calendar, Dialer, Truecaller, Google, Free Fire, etc.)
const queriesBlock = [
  '    <queries>',
  '        <intent>',
  '            <action android:name="android.intent.action.MAIN" />',
  '            <category android:name="android.intent.category.LAUNCHER" />',
  '        </intent>',
  '        <package android:name="com.whatsapp" />',
  '        <package android:name="com.whatsapp.w4b" />',
  '        <package android:name="com.google.android.youtube" />',
  '        <package android:name="com.google.android.apps.youtube.music" />',
  '        <package android:name="com.spotify.music" />',
  '        <package android:name="com.instagram.android" />',
  '        <package android:name="org.telegram.messenger" />',
  '        <package android:name="com.google.android.apps.maps" />',
  '        <package android:name="com.android.chrome" />',
  '        <package android:name="com.truecaller" />',
  '        <package android:name="com.dts.freefireth" />',
  '        <package android:name="com.dts.freefiremax" />',
  '        <package android:name="com.google.android.calendar" />',
  '        <package android:name="com.android.calendar" />',
  '        <package android:name="com.samsung.android.calendar" />',
  '        <package android:name="com.google.android.dialer" />',
  '        <package android:name="com.android.dialer" />',
  '        <package android:name="com.google.android.googlequicksearchbox" />',
  '        <package android:name="com.google.android.gm" />',
  '        <package android:name="com.android.vending" />',
  '        <package android:name="com.snapchat.android" />',
  '        <package android:name="com.facebook.katana" />',
  '        <package android:name="com.phonepe.app" />',
  '        <package android:name="net.one97.paytm" />',
  '        <package android:name="com.google.android.apps.nbu.paisa.user" />',
  '        <package android:name="com.pubg.imobile" />',
  '        <package android:name="com.netflix.mediaclient" />',
  '        <package android:name="in.startv.hotstar" />',
  '        <package android:name="com.amazon.mShop.android.shopping" />',
  '        <package android:name="com.flipkart.android" />',
  '        <package android:name="com.google.android.apps.photos" />',
        '        <package android:name="com.sec.android.app.camera" />',
        '        <package android:name="com.google.android.GoogleCamera" />',
        '        <package android:name="com.sec.android.app.clockpackage" />',
        '        <package android:name="com.google.android.deskclock" />',
        '        <package android:name="com.sec.android.app.sbrowser" />',
        '        <package android:name="com.android.settings" />',
        '        <intent>',
        '            <action android:name="android.intent.action.VIEW" />',
        '            <data android:scheme="https" />',
        '        </intent>',
        '        <intent>',
        '            <action android:name="android.intent.action.DIAL" />',
        '            <data android:scheme="tel" />',
        '        </intent>',
        '        <intent>',
        '            <action android:name="android.intent.action.CALL" />',
        '            <data android:scheme="tel" />',
        '        </intent>',
        '        <intent>',
        '            <action android:name="android.intent.action.SEARCH" />',
        '        </intent>',
        '        <intent>',
        '            <action android:name="android.intent.action.WEB_SEARCH" />',
        '        </intent>',
        '        <intent>',
        '            <action android:name="android.media.action.MEDIA_PLAY_FROM_SEARCH" />',
        '        </intent>',
        '        <intent>',
        '            <action android:name="android.media.action.STILL_IMAGE_CAMERA" />',
        '        </intent>',
        '        <intent>',
        '            <action android:name="android.media.action.IMAGE_CAPTURE" />',
        '        </intent>',
        '        <intent>',
        '            <action android:name="android.intent.action.SET_TIMER" />',
        '        </intent>',
        '        <intent>',
        '            <action android:name="android.intent.action.SET_ALARM" />',
        '        </intent>',
        '        <intent>',
        '            <action android:name="android.intent.action.SEND" />',
        '            <data android:mimeType="text/plain" />',
        '        </intent>',
        '        <package android:name="com.google.android.tts" />',
        '        <package android:name="com.google.android.as" />',
        '        <intent>',
        '            <action android:name="android.speech.RecognitionService" />',
        '        </intent>',
        '    </queries>',
        '',
].join('\n');

if (manifest.includes('<queries>')) {
  manifest = manifest.replace(/<queries>[\s\S]*?<\/queries>\s*/m, queriesBlock);
} else {
  manifest = manifest.replace('</manifest>', `${queriesBlock}</manifest>`);
}

fs.writeFileSync(manifestPath, manifest);

// 1b. Write Accessibility Service XML config & description string for zero-tap WhatsApp auto-send
const xmlDir = path.join('android', 'app', 'src', 'main', 'res', 'xml');
fs.mkdirSync(xmlDir, { recursive: true });
const a11yXmlPath = path.join(xmlDir, 'jarvis_accessibility_config.xml');
const a11yXml = [
  '<?xml version="1.0" encoding="utf-8"?>',
  '<accessibility-service xmlns:android="http://schemas.android.com/apk/res/android"',
  '    android:accessibilityEventTypes="typeWindowStateChanged|typeWindowContentChanged"',
  '    android:accessibilityFeedbackType="feedbackGeneric"',
  '    android:accessibilityFlags="flagDefault|flagRetrieveInteractiveWindows|flagReportViewIds"',
  '    android:canRetrieveWindowContent="true"',
  '    android:canPerformGestures="true"',
  '    android:canTakeScreenshot="true"',
  '    android:description="@string/jarvis_accessibility_desc"',
  '    android:notificationTimeout="100" />',
  '',
].join('\n');
fs.writeFileSync(a11yXmlPath, a11yXml);

// 1c. Write Google-style Home Screen Widget XML resources (pill search bar + Voice Mic + Camera Lens)
const drawableDir = path.join('android', 'app', 'src', 'main', 'res', 'drawable');
const layoutDir = path.join('android', 'app', 'src', 'main', 'res', 'layout');
fs.mkdirSync(drawableDir, { recursive: true });
fs.mkdirSync(layoutDir, { recursive: true });

fs.writeFileSync(
  path.join(drawableDir, 'jarvis_widget_bg.xml'),
  [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">',
    '    <solid android:color="#EE202124" />',
    '    <stroke android:width="1dp" android:color="#2EFFFFFF" />',
    '    <corners android:radius="28dp" />',
    '</shape>',
    '',
  ].join('\n')
);

fs.writeFileSync(
  path.join(drawableDir, 'jarvis_widget_chip_bg.xml'),
  [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="oval">',
    '    <solid android:color="#00000000" />',
    '</shape>',
    '',
  ].join('\n')
);

fs.writeFileSync(
  path.join(drawableDir, 'jarvis_ic_search.xml'),
  [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24">',
    '    <path android:strokeColor="#E8EAED" android:strokeWidth="2.0" android:strokeLineCap="round" android:strokeLineJoin="round" android:pathData="M10.5,4.2A6.3,6.3 0 1,1 4.2,10.5A6.3,6.3 0 0,1 10.5,4.2Z" />',
    '    <path android:strokeColor="#E8EAED" android:strokeWidth="2.0" android:strokeLineCap="round" android:pathData="M15.2,15.2L19.5,19.5" />',
    '    <path android:fillColor="#E8EAED" android:pathData="M18.5,2.5L19.1,4.4L21,5L19.1,5.6L18.5,7.5L17.9,5.6L16,5L17.9,4.4Z" />',
    '</vector>',
    '',
  ].join('\n')
);

fs.writeFileSync(
  path.join(drawableDir, 'jarvis_ic_arc.xml'),
  [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24">',
    '    <path android:strokeColor="#38BDF8" android:strokeWidth="2.0" android:pathData="M12,2.5A9.5,9.5 0 1,1 2.5,12A9.5,9.5 0 0,1 12,2.5Z" />',
    '    <path android:fillColor="#E0F2FE" android:pathData="M12,7.8A4.2,4.2 0 1,0 16.2,12A4.2,4.2 0 0,0 12,7.8Z" />',
    '</vector>',
    '',
  ].join('\n')
);

fs.writeFileSync(
  path.join(drawableDir, 'jarvis_ic_mic.xml'),
  [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24">',
    '    <path android:fillColor="#E8EAED" android:pathData="M12,14c1.66,0 3,-1.34 3,-3V5c0,-1.66 -1.34,-3 -3,-3S9,3.34 9,5v6c0,1.66 1.34,3 3,3zM17.3,11c0,3 -2.54,5.1 -5.3,5.1S6.7,14 6.7,11H5c0,3.41 2.72,6.23 6,6.72V21h2v-3.28c3.28,-0.49 6,-3.31 6,-6.72h-1.7z" />',
    '</vector>',
    '',
  ].join('\n')
);

fs.writeFileSync(
  path.join(drawableDir, 'jarvis_ic_lens.xml'),
  [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24">',
    '    <path android:strokeColor="#E8EAED" android:strokeWidth="2.0" android:strokeLineCap="round" android:strokeLineJoin="round" android:pathData="M4,9V6.5A2.5,2.5 0 0,1 6.5,4H9M15,4H17.5A2.5,2.5 0 0,1 20,6.5V9M4,15V17.5A2.5,2.5 0 0,0 6.5,20H9M15,20H17.5A2.5,2.5 0 0,0 20,17.5V15" />',
    '    <path android:fillColor="#E8EAED" android:pathData="M12,9.2A2.8,2.8 0 1,0 14.8,12A2.8,2.8 0 0,0 12,9.2Z" />',
    '    <path android:fillColor="#E8EAED" android:pathData="M17.4,15.9A1.5,1.5 0 1,0 18.9,17.4A1.5,1.5 0 0,0 17.4,15.9Z" />',
    '</vector>',
    '',
  ].join('\n')
);

fs.writeFileSync(
  path.join(layoutDir, 'jarvis_widget.xml'),
  [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"',
    '    android:id="@+id/jarvis_widget_root"',
    '    android:layout_width="match_parent"',
    '    android:layout_height="56dp"',
    '    android:background="@drawable/jarvis_widget_bg"',
    '    android:gravity="center_vertical"',
    '    android:orientation="horizontal"',
    '    android:paddingStart="16dp"',
    '    android:paddingEnd="10dp">',
    '    <ImageView',
    '        android:id="@+id/jarvis_widget_brand_icon"',
    '        android:layout_width="26dp"',
    '        android:layout_height="26dp"',
    '        android:contentDescription="J.A.R.V.I.S."',
    '        android:src="@drawable/jarvis_ic_arc" />',
    '    <TextView',
    '        android:id="@+id/jarvis_widget_prompt"',
    '        android:layout_width="0dp"',
    '        android:layout_height="match_parent"',
    '        android:layout_weight="1"',
    '        android:gravity="center_vertical"',
    '        android:text="" />',
    '    <ImageButton',
    '        android:id="@+id/jarvis_widget_search_btn"',
    '        android:layout_width="42dp"',
    '        android:layout_height="42dp"',
    '        android:layout_marginEnd="2dp"',
    '        android:background="@android:color/transparent"',
    '        android:contentDescription="AI Search"',
    '        android:padding="9dp"',
    '        android:scaleType="fitCenter"',
    '        android:src="@drawable/jarvis_ic_search" />',
    '    <ImageButton',
    '        android:id="@+id/jarvis_widget_mic_btn"',
    '        android:layout_width="42dp"',
    '        android:layout_height="42dp"',
    '        android:layout_marginEnd="2dp"',
    '        android:background="@android:color/transparent"',
    '        android:contentDescription="Voice Search"',
    '        android:padding="9dp"',
    '        android:scaleType="fitCenter"',
    '        android:src="@drawable/jarvis_ic_mic" />',
    '    <ImageButton',
    '        android:id="@+id/jarvis_widget_lens_btn"',
    '        android:layout_width="42dp"',
    '        android:layout_height="42dp"',
    '        android:background="@android:color/transparent"',
    '        android:contentDescription="J.A.R.V.I.S. Lens"',
    '        android:padding="9dp"',
    '        android:scaleType="fitCenter"',
    '        android:src="@drawable/jarvis_ic_lens" />',
    '</LinearLayout>',
    '',
  ].join('\n')
);

fs.writeFileSync(
  path.join(xmlDir, 'jarvis_widget_info.xml'),
  [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"',
    '    android:initialLayout="@layout/jarvis_widget"',
    '    android:minHeight="48dp"',
    '    android:minWidth="250dp"',
    '    android:resizeMode="horizontal"',
    '    android:targetCellHeight="1"',
    '    android:targetCellWidth="4"',
    '    android:updatePeriodMillis="0"',
    '    android:widgetCategory="home_screen" />',
    '',
  ].join('\n')
);

const valuesDir = path.join('android', 'app', 'src', 'main', 'res', 'values');
fs.mkdirSync(valuesDir, { recursive: true });
const stringsXmlPath = path.join(valuesDir, 'strings.xml');
const a11yDesc = 'Allows JARVIS to press the WhatsApp Send button automatically only when you explicitly command JARVIS to send a WhatsApp message.';
if (fs.existsSync(stringsXmlPath)) {
  let stringsXml = fs.readFileSync(stringsXmlPath, 'utf8');
  if (!stringsXml.includes('jarvis_accessibility_desc')) {
    stringsXml = stringsXml.replace(
      '</resources>',
      `    <string name="jarvis_accessibility_desc">${a11yDesc}</string>\n</resources>`
    );
    fs.writeFileSync(stringsXmlPath, stringsXml);
  }
} else {
  const defaultStringsXml = [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<resources>',
    `    <string name="jarvis_accessibility_desc">${a11yDesc}</string>`,
    '</resources>',
    '',
  ].join('\n');
  fs.writeFileSync(stringsXmlPath, defaultStringsXml);
}

// 2. Copy exact user-provided Jarvis AI logo into Android mipmap launcher folders & configure Adaptive Icons
const iconSquareSrc = path.join('public', 'pwa-512x512.png');
const iconRoundSrc = path.join('public', 'pwa-maskable-512x512.png');
const iconAdaptiveFgSrc = path.join('public', 'android-adaptive-fg.png');
const resDir = path.join('android', 'app', 'src', 'main', 'res');
if (fs.existsSync(iconSquareSrc) && fs.existsSync(resDir)) {
  for (const folder of fs.readdirSync(resDir)) {
    if (folder.startsWith('mipmap-') && !folder.includes('anydpi')) {
      const targetDir = path.join(resDir, folder);
      const destMain = path.join(targetDir, 'ic_launcher.png');
      const destRound = path.join(targetDir, 'ic_launcher_round.png');
      const destFg = path.join(targetDir, 'ic_launcher_foreground.png');
      if (fs.existsSync(destMain) || folder.startsWith('mipmap-')) {
        fs.copyFileSync(iconSquareSrc, destMain);
      }
      fs.copyFileSync(fs.existsSync(iconRoundSrc) ? iconRoundSrc : iconSquareSrc, destRound);
      fs.copyFileSync(fs.existsSync(iconAdaptiveFgSrc) ? iconAdaptiveFgSrc : iconSquareSrc, destFg);
    }
  }
  const valuesDir = path.join(resDir, 'values');
  fs.mkdirSync(valuesDir, { recursive: true });
  const bgXmlPath = path.join(valuesDir, 'ic_launcher_background.xml');
  const bgXml = [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<resources>',
    '    <color name="ic_launcher_background">#000000</color>',
    '</resources>',
    '',
  ].join('\n');
  fs.writeFileSync(bgXmlPath, bgXml);

  const anyDpiDir = path.join(resDir, 'mipmap-anydpi-v26');
  fs.mkdirSync(anyDpiDir, { recursive: true });
  const adaptiveIconXml = [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">',
    '    <background android:drawable="@color/ic_launcher_background"/>',
    '    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>',
    '</adaptive-icon>',
    '',
  ].join('\n');
  fs.writeFileSync(path.join(anyDpiDir, 'ic_launcher.xml'), adaptiveIconXml);
  fs.writeFileSync(path.join(anyDpiDir, 'ic_launcher_round.xml'), adaptiveIconXml);
}

const javaDir = path.join('android', 'app', 'src', 'main', 'java', 'com', 'jarvis', 'assistant');
fs.mkdirSync(javaDir, { recursive: true });

// 3. Generate JarvisBootReceiver.java so Always-On JARVIS resumes after phone reboot
const bootReceiverPath = path.join(javaDir, 'JarvisBootReceiver.java');
const bootReceiverCode = `package com.jarvis.assistant;

import android.Manifest;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import androidx.core.content.ContextCompat;

public class JarvisBootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        if ("com.jarvis.assistant.REMINDER_TRIGGER".equals(action)) {
            String remText = intent.getStringExtra("reminderText");
            String remId = intent.getStringExtra("reminderId");
            Intent svc = new Intent(context, JarvisBackgroundService.class);
            svc.setAction(JarvisBackgroundService.ACTION_FIRE_REMINDER);
            if (remText != null) svc.putExtra("reminderText", remText);
            if (remId != null) svc.putExtra("reminderId", remId);
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    context.startForegroundService(svc);
                } else {
                    context.startService(svc);
                }
            } catch (Throwable ignored) {
            }
            return;
        }
        if (!Intent.ACTION_BOOT_COMPLETED.equals(action)
            && !"android.intent.action.QUICKBOOT_POWERON".equals(action)
            && !Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)
            && !"com.jarvis.assistant.RESTART_SERVICE".equals(action)) {
            return;
        }
        SharedPreferences prefs = context.getSharedPreferences("jarvis_prefs", Context.MODE_PRIVATE);
        boolean bgEnabled = prefs.getBoolean("backgroundMode", true);
        boolean alwaysOn = prefs.getBoolean("alwaysOnWakeWord", true);
        boolean hasMic = ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;

        if (bgEnabled && alwaysOn && hasMic) {
            Intent serviceIntent = new Intent(context, JarvisBackgroundService.class);
            serviceIntent.setAction(JarvisBackgroundService.ACTION_START_LISTENING);
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    context.startForegroundService(serviceIntent);
                } else {
                    context.startService(serviceIntent);
                }
            } catch (Throwable ignored) {
            }
        }
    }
}
`;
fs.writeFileSync(bootReceiverPath, bootReceiverCode);

// 3a0. Generate JarvisNotificationListenerService.java for Smart Notification Filtering & Proactive Spoken Alerts
const notificationListenerPath = path.join(javaDir, 'JarvisNotificationListenerService.java');
const notificationListenerCode = `package com.jarvis.assistant;

import android.app.Notification;
import android.content.ComponentName;
import android.content.Context;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.provider.Settings;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

public class JarvisNotificationListenerService extends NotificationListenerService {
    private static final int MAX_RECENT = 15;
    private static final List<JSONObject> recentNotifications = new ArrayList<>();
    private static volatile long lastNotifiedAtMs = 0L;
    private static volatile String lastNotifSignature = "";

    public static boolean isPermissionGranted(Context ctx) {
        if (ctx == null) return false;
        try {
            String flat = Settings.Secure.getString(ctx.getContentResolver(), "enabled_notification_listeners");
            if (flat == null || flat.isEmpty()) return false;
            ComponentName cn = new ComponentName(ctx, JarvisNotificationListenerService.class);
            return flat.contains(cn.flattenToString()) || flat.contains(ctx.getPackageName() + "/");
        } catch (Exception ignored) {
            return false;
        }
    }

    public static String getRecentNotificationsJson() {
        synchronized (recentNotifications) {
            JSONArray arr = new JSONArray();
            for (JSONObject obj : recentNotifications) {
                arr.put(obj);
            }
            return arr.toString();
        }
    }

    public static int getUnreadCount() {
        synchronized (recentNotifications) {
            return recentNotifications.size();
        }
    }

    public static void clearNotifications() {
        synchronized (recentNotifications) {
            recentNotifications.clear();
        }
    }

    public static String getUnreadSummary(Context ctx, boolean isHindi) {
        if (!isPermissionGranted(ctx)) {
            return isHindi
                ? "सर, नोटिफिकेशन पढ़ने के लिए पहले Settings में JARVIS Notification Access चालू करें।"
                : "Sir, please enable JARVIS Notification Access in Settings first so I can read incoming messages.";
        }
        List<JSONObject> copy;
        synchronized (recentNotifications) {
            copy = new ArrayList<>(recentNotifications);
        }
        if (copy.isEmpty()) {
            return isHindi
                ? "सर, अभी कोई नया ज़रूरी नोटिफिकेशन या मैसेज नहीं है।"
                : "All clear, Sir. No important unread notifications at the moment.";
        }
        int total = copy.size();
        int limit = Math.min(3, total);
        StringBuilder sb = new StringBuilder();
        sb.append(isHindi
            ? "सर, आपके पास " + total + " ज़रूरी नोटिफिकेशन हैं। "
            : "Sir, you have " + total + " important notification" + (total > 1 ? "s" : "") + ". ");
        for (int i = 0; i < limit; i++) {
            JSONObject item = copy.get(i);
            String app = item.optString("app", "App");
            String sender = item.optString("sender", "");
            String text = item.optString("text", "");
            if (text.length() > 80) text = text.substring(0, 77) + "...";
            if (!sender.isEmpty()) {
                sb.append(app).append(" — ").append(sender).append(": ").append(text).append(". ");
            } else {
                sb.append(app).append(": ").append(text).append(". ");
            }
        }
        return sb.toString().trim();
    }

    private static boolean isSpamOrPromotional(String pkgLower, String title, String text) {
        String combined = ((title != null ? title : "") + " " + (text != null ? text : "")).toLowerCase(Locale.ROOT);
        if (combined.trim().length() < 2) return true;
        if (combined.matches(".*\\\\b(?:otp|one[\\\\s-]*time[\\\\s-]*password|verification\\\\s+code|cashback|sale|discount|loan|pre[\\\\s-]*approved|coupon|promo|win\\\\s+rs|congratulations\\\\s+you|recharge\\\\s+now|limited\\\\s+time|flat\\\\s+\\\\d+%|use\\\\s+code|sponsored|ad:)\\\\b.*")
            || combined.contains("% off")
            || combined.contains("upto ")
            || combined.contains("up to ")
            || combined.contains("offer ends")) {
            return true;
        }
        if (pkgLower.contains("android.systemui")
            || pkgLower.contains("vending")
            || pkgLower.contains("providers.downloads")
            || pkgLower.contains("battery")
            || pkgLower.contains("samsung.android.app.clockpackage")) {
            return true;
        }
        return false;
    }

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        if (sbn == null) return;
        try {
            String pkg = sbn.getPackageName();
            if (pkg == null || pkg.equals(getPackageName())) return;
            Notification notif = sbn.getNotification();
            if (notif == null) return;
            Bundle extras = notif.extras;
            if (extras == null) return;
            CharSequence titleCs = extras.getCharSequence(Notification.EXTRA_TITLE);
            CharSequence textCs = extras.getCharSequence(Notification.EXTRA_BIG_TEXT);
            if (textCs == null || textCs.length() == 0) {
                textCs = extras.getCharSequence(Notification.EXTRA_TEXT);
            }
            String title = titleCs != null ? titleCs.toString().replaceAll("\\\\s+", " ").trim() : "";
            String text = textCs != null ? textCs.toString().replaceAll("\\\\s+", " ").trim() : "";

            String pkgLower = pkg.toLowerCase(Locale.ROOT);
            if (pkgLower.contains("incallui") || pkgLower.contains("dialer") || pkgLower.contains("telecom") || pkgLower.contains("com.android.phone")) {
                if (!title.isEmpty() || !text.isEmpty()) {
                    JarvisBackgroundService.onIncomingCallNotificationInfo(title, text);
                }
                return;
            }

            if ((notif.flags & Notification.FLAG_ONGOING_EVENT) != 0
                || (notif.flags & Notification.FLAG_FOREGROUND_SERVICE) != 0) {
                return;
            }
            if (title.isEmpty() && text.isEmpty()) return;

            if (isSpamOrPromotional(pkgLower, title, text)) {
                return;
            }

            String appLabel = pkg;
            try {
                PackageManager pm = getPackageManager();
                CharSequence lbl = pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0));
                if (lbl != null && lbl.length() > 0) {
                    appLabel = lbl.toString().trim();
                }
            } catch (Exception ignored) {
            }

            String sig = (pkgLower + "|" + title.toLowerCase(Locale.ROOT) + "|" + text.toLowerCase(Locale.ROOT));
            long now = System.currentTimeMillis();
            if (sig.equals(lastNotifSignature) && (now - lastNotifiedAtMs) < 10000L) {
                return;
            }
            lastNotifSignature = sig;
            lastNotifiedAtMs = now;

            JSONObject obj = new JSONObject();
            obj.put("app", appLabel);
            obj.put("packageName", pkg);
            obj.put("sender", title);
            obj.put("text", text);
            obj.put("timeMs", now);

            synchronized (recentNotifications) {
                recentNotifications.add(0, obj);
                while (recentNotifications.size() > MAX_RECENT) {
                    recentNotifications.remove(recentNotifications.size() - 1);
                }
            }

            JarvisBackgroundService.onImportantNotificationArrived(appLabel, title, text);
        } catch (Exception ignored) {
        }
    }
}
`;
fs.writeFileSync(notificationListenerPath, notificationListenerCode);

// 3a. Generate JarvisVoiceAuth.java for Owner Voice Recognition & Lock-Screen Speaker Verification
const voiceAuthPath = path.join(javaDir, 'JarvisVoiceAuth.java');
const voiceAuthCode = `package com.jarvis.assistant;

import android.Manifest;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaCodec;
import android.media.MediaExtractor;
import android.media.MediaFormat;
import android.media.MediaRecorder;
import android.media.audiofx.AcousticEchoCanceler;
import android.media.audiofx.AutomaticGainControl;
import android.media.audiofx.NoiseSuppressor;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import androidx.core.content.ContextCompat;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONObject;

public class JarvisVoiceAuth {
    private static final String PREF_NAME = "jarvis_prefs";
    private static final String KEY_PROFILE = "ownerVoiceProfile";
    private static final String KEY_LOCK_ENABLED = "ownerVoiceLockEnabled";
    private static final String KEY_SHIELD_ENABLED = "ownerCommandShieldEnabled";
    private static final int SAMPLE_RATE = 16000;
    private static final int[] BAND_FREQS = new int[]{ 140, 220, 320, 460, 650, 900, 1220, 1620, 2100, 2650, 3300, 4050 };
    private static final int[] MEL_CENTERS = new int[]{ 130, 195, 275, 370, 480, 610, 770, 960, 1180, 1450, 1780, 2180, 2650, 3200, 3850, 4550 };
    private static final long OWNER_LEASE_MS = 22000L;
    private static final long OWNER_LOCK_LEASE_MS = 12000L;
    private static final int ROLLING_CAPACITY = SAMPLE_RATE * 2;
    private static final short[] ROLLING_PCM = new short[ROLLING_CAPACITY];
    private static int rollingCount = 0;
    private static long rollingUpdatedAtMs = 0L;
    private static final Object ROLLING_LOCK = new Object();
    private static final ExecutorService AUTH_POOL = Executors.newSingleThreadExecutor();
    private static final Handler MAIN_HANDLER = new Handler(Looper.getMainLooper());
    private static volatile boolean captureBusy = false;
    private static volatile long lastOwnerVerifiedAtMs = 0L;

    public interface EnrollCallback {
        void onState(String status, String message);
    }

    public interface VerifyCallback {
        void onResult(boolean matched, double score, String reason);
    }

    public static double getMatchedThreshold(Context ctx) {
        int cnt = getOwnerProfileSampleCount(ctx);
        // Balanced Siri-grade threshold: accepts owner across all moods (angry, laughing, soft, sleepy, loud) and 4-5m away while blocking strangers
        if (cnt >= 4) return 0.45;
        if (cnt >= 2) return 0.47;
        return 0.49;
    }

    public static void feedRollingStandbyAudio(short[] ringBuf, int writePos, int totalCollected) {
        if (ringBuf == null || ringBuf.length == 0 || totalCollected <= 0) return;
        int copyLen = Math.min(ROLLING_CAPACITY, Math.min(ringBuf.length, totalCollected));
        synchronized (ROLLING_LOCK) {
            int start = (writePos - copyLen + ringBuf.length) % ringBuf.length;
            for (int i = 0; i < copyLen; i++) {
                ROLLING_PCM[i] = ringBuf[(start + i) % ringBuf.length];
            }
            rollingCount = copyLen;
            rollingUpdatedAtMs = System.currentTimeMillis();
        }
    }

    public static boolean tryQuickMatchFromStandbyBuffer(Context ctx) {
        if (ctx == null) return false;
        long age = System.currentTimeMillis() - rollingUpdatedAtMs;
        if (age > 6500L) return false;
        short[] snapshot;
        synchronized (ROLLING_LOCK) {
            if (rollingCount < 3200) return false;
            snapshot = new short[rollingCount];
            System.arraycopy(ROLLING_PCM, 0, snapshot, 0, rollingCount);
        }
        Context appCtx = ctx.getApplicationContext();
        double bestScore = 0.0;
        VoiceSignature sigFull = extractSignatureFromPcm(snapshot, snapshot.length, true);
        if (sigFull != null && sigFull.voicedFrames >= 3) {
            bestScore = scoreSignatureAgainstOwner(appCtx, sigFull);
        }
        if (snapshot.length > SAMPLE_RATE) {
            int tailLen = SAMPLE_RATE;
            short[] recentSlice = new short[tailLen];
            System.arraycopy(snapshot, snapshot.length - tailLen, recentSlice, 0, tailLen);
            VoiceSignature sigRecent = extractSignatureFromPcm(recentSlice, recentSlice.length, true);
            if (sigRecent != null && sigRecent.voicedFrames >= 3) {
                double recentScore = scoreSignatureAgainstOwner(appCtx, sigRecent);
                if (recentScore > bestScore) {
                    bestScore = recentScore;
                }
            }
        }
        if (snapshot.length >= 9600) {
            int peakLen = Math.min(12800, snapshot.length);
            short[] activeSlice = new short[peakLen];
            System.arraycopy(snapshot, snapshot.length - peakLen, activeSlice, 0, peakLen);
            VoiceSignature sigActive = extractSignatureFromPcm(activeSlice, activeSlice.length, true);
            if (sigActive != null && sigActive.voicedFrames >= 3) {
                double activeScore = scoreSignatureAgainstOwner(appCtx, sigActive);
                if (activeScore > bestScore) {
                    bestScore = activeScore;
                }
            }
        }
        double threshold = Math.max(0.42, getMatchedThreshold(appCtx) - 0.06);
        if (bestScore >= threshold) {
            markOwnerVerifiedNow();
            return true;
        }
        return false;
    }

    private static JSONArray parseSamplesArray(String jsonRaw) {
        JSONArray result = new JSONArray();
        if (jsonRaw == null || !jsonRaw.trim().startsWith("{")) return result;
        try {
            JSONObject root = new JSONObject(jsonRaw);
            JSONArray samples = root.optJSONArray("samples");
            if (samples != null && samples.length() > 0) {
                for (int i = 0; i < samples.length(); i++) {
                    JSONObject item = samples.optJSONObject(i);
                    if (item != null && item.optJSONArray("bands") != null) {
                        result.put(item);
                    }
                }
                return result;
            }
            if (root.optJSONArray("bands") != null) {
                root.put("label", "normal");
                result.put(root);
            }
        } catch (Exception ignored) {
        }
        return result;
    }

    public static boolean hasOwnerProfile(Context ctx) {
        if (ctx == null) return false;
        String json = ctx.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE).getString(KEY_PROFILE, "");
        return parseSamplesArray(json).length() > 0;
    }

    public static int getOwnerProfileSampleCount(Context ctx) {
        if (ctx == null) return 0;
        String json = ctx.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE).getString(KEY_PROFILE, "");
        return parseSamplesArray(json).length();
    }

    public static boolean hasSleepyToneSample(Context ctx) {
        if (ctx == null) return false;
        String json = ctx.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE).getString(KEY_PROFILE, "");
        JSONArray arr = parseSamplesArray(json);
        for (int i = 0; i < arr.length(); i++) {
            JSONObject obj = arr.optJSONObject(i);
            if (obj != null && "sleepy".equalsIgnoreCase(obj.optString("label", ""))) {
                return true;
            }
        }
        return false;
    }

    public static boolean isOwnerLockEnabled(Context ctx) {
        if (ctx == null) return false;
        return ctx.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE).getBoolean(KEY_LOCK_ENABLED, false);
    }

    public static boolean isOwnerLockActive(Context ctx) {
        return hasOwnerProfile(ctx) && isOwnerLockEnabled(ctx);
    }

    public static boolean isOwnerCommandShieldEnabled(Context ctx) {
        if (ctx == null) return false;
        return ctx.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE).getBoolean(KEY_SHIELD_ENABLED, false);
    }

    public static boolean isOwnerCommandShieldActive(Context ctx) {
        return hasOwnerProfile(ctx) && isOwnerCommandShieldEnabled(ctx);
    }

    public static boolean hasRecentOwnerVerification() {
        return hasRecentOwnerVerification(OWNER_LEASE_MS);
    }

    public static boolean hasRecentOwnerVerification(long maxAgeMs) {
        return lastOwnerVerifiedAtMs > 0L && (System.currentTimeMillis() - lastOwnerVerifiedAtMs) < maxAgeMs;
    }

    public static boolean hasRecentOwnerLockVerification() {
        return hasRecentOwnerVerification(OWNER_LOCK_LEASE_MS);
    }

    public static void markOwnerVerifiedNow() {
        lastOwnerVerifiedAtMs = System.currentTimeMillis();
    }

    public static void clearRecentOwnerVerification() {
        lastOwnerVerifiedAtMs = 0L;
    }

    public static boolean setOwnerLockEnabled(Context ctx, boolean enabled) {
        if (ctx == null) return false;
        ctx.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE)
            .edit()
            .putBoolean(KEY_LOCK_ENABLED, enabled)
            .apply();
        return true;
    }

    public static boolean setOwnerCommandShieldEnabled(Context ctx, boolean enabled) {
        if (ctx == null) return false;
        ctx.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE)
            .edit()
            .putBoolean(KEY_SHIELD_ENABLED, enabled)
            .apply();
        return true;
    }

    public static boolean clearOwnerProfile(Context ctx) {
        if (ctx == null) return false;
        lastOwnerVerifiedAtMs = 0L;
        ctx.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE)
            .edit()
            .remove(KEY_PROFILE)
            .putBoolean(KEY_LOCK_ENABLED, false)
            .putBoolean(KEY_SHIELD_ENABLED, false)
            .apply();
        return true;
    }

    public interface LevelCallback {
        void onLevel(int level, String phase);
    }

    public static void enrollOwnerVoiceAsync(Context ctx, EnrollCallback cb) {
        enrollOwnerVoiceToneAsync(ctx, "normal", cb, null);
    }

    public static void enrollOwnerVoiceToneAsync(Context ctx, String toneLabelRaw, EnrollCallback cb) {
        enrollOwnerVoiceToneAsync(ctx, toneLabelRaw, cb, null);
    }

    public static void enrollOwnerVoiceToneAsync(Context ctx, String toneLabelRaw, EnrollCallback cb, LevelCallback levelCb) {
        if (ctx == null) return;
        final Context appCtx = ctx.getApplicationContext();
        String normalizedLabel = "normal";
        if ("sleepy".equalsIgnoreCase(toneLabelRaw)) normalizedLabel = "sleepy";
        else if ("clarity".equalsIgnoreCase(toneLabelRaw)) normalizedLabel = "clarity";
        else if ("full_voice".equalsIgnoreCase(toneLabelRaw) || "full".equalsIgnoreCase(toneLabelRaw)) normalizedLabel = "full_voice";
        else if ("step1".equalsIgnoreCase(toneLabelRaw)) normalizedLabel = "step1";
        else if ("step2".equalsIgnoreCase(toneLabelRaw)) normalizedLabel = "step2";
        else if ("step3".equalsIgnoreCase(toneLabelRaw)) normalizedLabel = "step3";
        final String toneLabel = normalizedLabel;

        if (ContextCompat.checkSelfPermission(appCtx, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            if (cb != null) MAIN_HANDLER.post(() -> cb.onState("failed", "Microphone permission is required."));
            return;
        }
        if (captureBusy) {
            if (cb != null) MAIN_HANDLER.post(() -> cb.onState("failed", "Voice capture already in progress."));
            return;
        }
        String promptMsg;
        if ("full_voice".equals(toneLabel)) {
            promptMsg = "Speak naturally for 5 sec (Hindi/English, normal + soft/loud tones)...";
        } else if ("step1".equals(toneLabel)) {
            promptMsg = "Listening... Say \\"Hey Jarvis\\" naturally";
        } else if ("step2".equals(toneLabel)) {
            promptMsg = "Listening... Say \\"Ok Jarvis, phone lock ho jao\\"";
        } else if ("step3".equals(toneLabel)) {
            promptMsg = "Listening... Say \\"Jarvis, phone unlock karo\\"";
        } else if ("sleepy".equals(toneLabel)) {
            promptMsg = "Listening... Speak softly in your low / sleepy voice";
        } else if ("clarity".equals(toneLabel)) {
            promptMsg = "Listening... Say \\"Hey Jarvis, lock and unlock my phone\\"";
        } else {
            promptMsg = "Listening... Say \\"Hey Jarvis, this is Boss Adnan\\"";
        }
        if (cb != null) MAIN_HANDLER.post(() -> cb.onState("listening", promptMsg));
        AUTH_POOL.execute(() -> {
            captureBusy = true;
            try {
                JarvisBackgroundService.pauseRecognizerForExternalAudio(appCtx);
                try { Thread.sleep(130L); } catch (InterruptedException ignored) {}

                if ("full_voice".equals(toneLabel)) {
                    short[] fullPcm = captureGuidedVoicePcm(8500L, 5200, levelCb);
                    if (fullPcm == null || fullPcm.length < 4800) {
                        if (cb != null) MAIN_HANDLER.post(() -> cb.onState("failed", "Could not hear continuous speech. Tap Full Voice and speak clearly for 5 seconds."));
                        return;
                    }
                    int savedSlices = saveMultiWindowSamplesToVault(appCtx, fullPcm, fullPcm.length, "full_", 4);
                    if (savedSlices <= 0) {
                        if (cb != null) MAIN_HANDLER.post(() -> cb.onState("failed", "Speech was too quiet or short. Speak clearly for 5 seconds."));
                        return;
                    }
                    markOwnerVerifiedNow();
                    int totalCount = getOwnerProfileSampleCount(appCtx);
                    String fullMsg = "Captured " + savedSlices + " multi-tone slices (" + totalCount + " total in Owner Vault, Siri clarity active).";
                    if (cb != null) MAIN_HANDLER.post(() -> cb.onState("saved", fullMsg));
                    return;
                }

                VoiceSignature sig = captureGuidedVoiceSignature(7500L, 1250, levelCb);
                if (sig == null || sig.voicedFrames < 2) {
                    if (cb != null) MAIN_HANDLER.post(() -> cb.onState("failed", "Did not catch speech in 7 seconds. Tap Retry and speak when bar moves."));
                    return;
                }
                int totalSamples = saveSingleSampleToVault(appCtx, toneLabel, sig);
                markOwnerVerifiedNow();

                String savedMsg;
                if ("step1".equals(toneLabel)) {
                    savedMsg = "Step 1 saved! Voice match active (" + Math.round(sig.pitchHz) + " Hz).";
                } else if ("step2".equals(toneLabel)) {
                    savedMsg = "Step 2 saved! Lock phrase calibrated (" + totalSamples + " samples).";
                } else if ("step3".equals(toneLabel)) {
                    savedMsg = "Voice Match complete! (" + totalSamples + " samples, Siri clarity armed).";
                } else if ("sleepy".equals(toneLabel)) {
                    savedMsg = "Low-tone owner voice calibrated (" + totalSamples + " tones active).";
                } else if ("clarity".equals(toneLabel)) {
                    savedMsg = "Siri vocal clarity calibrated for Boss Adnan (" + Math.round(sig.pitchHz) + " Hz, " + totalSamples + " profiles).";
                } else {
                    savedMsg = "Owner voiceprint enrolled (" + Math.round(sig.pitchHz) + " Hz) and Voice Lock enabled.";
                }
                if (cb != null) MAIN_HANDLER.post(() -> cb.onState("saved", savedMsg));
            } catch (Exception e) {
                if (cb != null) MAIN_HANDLER.post(() -> cb.onState("failed", "Voice enrollment failed. Please try again."));
            } finally {
                captureBusy = false;
                if (levelCb != null) MAIN_HANDLER.post(() -> levelCb.onLevel(0, "idle"));
                JarvisBackgroundService.resumeRecognizerAfterExternalAudio(appCtx);
            }
        });
    }

    public static void enrollOwnerVoiceFromMediaUriAsync(Context ctx, Uri uri, EnrollCallback cb, LevelCallback levelCb) {
        if (ctx == null || uri == null) {
            if (cb != null) MAIN_HANDLER.post(() -> cb.onState("failed", "No video or audio file selected."));
            return;
        }
        final Context appCtx = ctx.getApplicationContext();
        if (captureBusy) {
            if (cb != null) MAIN_HANDLER.post(() -> cb.onState("failed", "Voice processing already in progress."));
            return;
        }
        if (cb != null) MAIN_HANDLER.post(() -> cb.onState("listening", "Analyzing your video/audio clip for Siri-clarity voiceprints..."));
        AUTH_POOL.execute(() -> {
            captureBusy = true;
            try {
                if (levelCb != null) MAIN_HANDLER.post(() -> levelCb.onLevel(35, "waiting"));
                short[] pcm = decodeMediaUriToMono16k(appCtx, uri, 45);
                if (pcm == null || pcm.length < 4800) {
                    if (cb != null) MAIN_HANDLER.post(() -> cb.onState("failed", "Could not read clear voice audio from that video/audio file."));
                    return;
                }
                if (levelCb != null) MAIN_HANDLER.post(() -> levelCb.onLevel(82, "recording"));
                int savedSlices = saveMultiWindowSamplesToVault(appCtx, pcm, pcm.length, "media_", 6);
                if (savedSlices <= 0) {
                    if (cb != null) MAIN_HANDLER.post(() -> cb.onState("failed", "No clear speech found in that clip. Pick a video/audio where only you are speaking clearly."));
                    return;
                }
                markOwnerVerifiedNow();
                int totalCount = getOwnerProfileSampleCount(appCtx);
                String doneMsg = "Extracted " + savedSlices + " owner voice tones from video/audio (" + totalCount + " total in Vault)!";
                if (cb != null) MAIN_HANDLER.post(() -> cb.onState("saved", doneMsg));
            } catch (Throwable t) {
                if (cb != null) MAIN_HANDLER.post(() -> cb.onState("failed", "Video/audio voice import failed. Try an MP4, M4A, or MP3 clip."));
            } finally {
                captureBusy = false;
                if (levelCb != null) MAIN_HANDLER.post(() -> levelCb.onLevel(0, "idle"));
            }
        });
    }

    private static JSONObject signatureToJsonObject(String label, VoiceSignature sig) throws Exception {
        JSONObject sampleObj = new JSONObject();
        sampleObj.put("label", label);
        sampleObj.put("ver", 2);
        sampleObj.put("pitch", sig.pitchHz);
        sampleObj.put("zcr", sig.zcr);
        sampleObj.put("bright", sig.brightness);
        sampleObj.put("hnr", sig.harmonicity);
        JSONArray bands = new JSONArray();
        for (double b : sig.bands) bands.put(b);
        sampleObj.put("bands", bands);
        JSONArray contrast = new JSONArray();
        for (double c : sig.contrast) contrast.put(c);
        sampleObj.put("contrast", contrast);
        if (sig.melBands != null) {
            JSONArray melArr = new JSONArray();
            for (double m : sig.melBands) melArr.put(m);
            sampleObj.put("melBands", melArr);
        }
        if (sig.melContrast != null) {
            JSONArray melCArr = new JSONArray();
            for (double mc : sig.melContrast) melCArr.put(mc);
            sampleObj.put("melContrast", melCArr);
        }
        return sampleObj;
    }

    private static int saveSingleSampleToVault(Context appCtx, String toneLabel, VoiceSignature sig) throws Exception {
        JSONObject sampleObj = signatureToJsonObject(toneLabel, sig);
        SharedPreferences sp = appCtx.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE);
        JSONArray existing = parseSamplesArray(sp.getString(KEY_PROFILE, ""));
        JSONArray updated = new JSONArray();
        for (int i = 0; i < existing.length(); i++) {
            JSONObject item = existing.optJSONObject(i);
            if (item != null && !toneLabel.equalsIgnoreCase(item.optString("label", "normal"))) {
                updated.put(item);
            }
        }
        updated.put(sampleObj);
        JSONObject container = new JSONObject();
        container.put("samples", updated);
        sp.edit()
            .putString(KEY_PROFILE, container.toString())
            .putBoolean(KEY_LOCK_ENABLED, true)
            .apply();
        return updated.length();
    }

    private static int saveMultiWindowSamplesToVault(Context appCtx, short[] pcm, int totalSamples, String labelPrefix, int maxSlices) throws Exception {
        int winLen = SAMPLE_RATE * 2;
        int hopLen = SAMPLE_RATE;
        java.util.List<VoiceSignature> found = new java.util.ArrayList<>();
        if (totalSamples <= winLen) {
            normalizeSoftAudioInPlace(pcm, totalSamples);
            VoiceSignature single = extractSignatureFromPcm(pcm, totalSamples, true);
            if (single != null && single.voicedFrames >= 4) found.add(single);
        } else {
            for (int off = 0; off + 9600 <= totalSamples && found.size() < 14; off += hopLen) {
                int len = Math.min(winLen, totalSamples - off);
                short[] chunk = new short[len];
                System.arraycopy(pcm, off, chunk, 0, len);
                normalizeSoftAudioInPlace(chunk, len);
                VoiceSignature vs = extractSignatureFromPcm(chunk, len, true);
                if (vs != null && vs.voicedFrames >= 6) {
                    found.add(vs);
                }
            }
            if (found.isEmpty()) {
                int usable = Math.min(totalSamples, SAMPLE_RATE * 6);
                short[] fallbackChunk = new short[usable];
                System.arraycopy(pcm, 0, fallbackChunk, 0, usable);
                normalizeSoftAudioInPlace(fallbackChunk, usable);
                VoiceSignature vs = extractSignatureFromPcm(fallbackChunk, usable, true);
                if (vs != null && vs.voicedFrames >= 3) found.add(vs);
            }
        }
        if (found.isEmpty()) return 0;

        SharedPreferences sp = appCtx.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE);
        JSONArray existing = parseSamplesArray(sp.getString(KEY_PROFILE, ""));
        JSONArray updated = new JSONArray();
        for (int i = 0; i < existing.length(); i++) {
            JSONObject item = existing.optJSONObject(i);
            if (item != null && !item.optString("label", "").startsWith(labelPrefix)) {
                updated.put(item);
            }
        }
        int keepCount = Math.min(maxSlices, found.size());
        for (int k = 0; k < keepCount; k++) {
            int srcIdx = (keepCount == 1) ? 0 : (int) Math.round((k * (found.size() - 1.0)) / (keepCount - 1.0));
            updated.put(signatureToJsonObject(labelPrefix + (k + 1), found.get(srcIdx)));
        }
        JSONObject container = new JSONObject();
        container.put("samples", updated);
        sp.edit()
            .putString(KEY_PROFILE, container.toString())
            .putBoolean(KEY_LOCK_ENABLED, true)
            .apply();
        return keepCount;
    }

    private static short[] decodeMediaUriToMono16k(Context ctx, Uri uri, int maxSeconds) {
        MediaExtractor extractor = null;
        MediaCodec codec = null;
        try {
            extractor = new MediaExtractor();
            extractor.setDataSource(ctx, uri, null);
            int audioTrackIdx = -1;
            MediaFormat audioFormat = null;
            for (int i = 0; i < extractor.getTrackCount(); i++) {
                MediaFormat fmt = extractor.getTrackFormat(i);
                String mime = fmt.getString(MediaFormat.KEY_MIME);
                if (mime != null && mime.startsWith("audio/")) {
                    audioTrackIdx = i;
                    audioFormat = fmt;
                    break;
                }
            }
            if (audioTrackIdx < 0 || audioFormat == null) return null;
            extractor.selectTrack(audioTrackIdx);
            String mime = audioFormat.getString(MediaFormat.KEY_MIME);
            int srcRate = audioFormat.containsKey(MediaFormat.KEY_SAMPLE_RATE) ? audioFormat.getInteger(MediaFormat.KEY_SAMPLE_RATE) : 44100;
            int channels = audioFormat.containsKey(MediaFormat.KEY_CHANNEL_COUNT) ? audioFormat.getInteger(MediaFormat.KEY_CHANNEL_COUNT) : 1;
            int pcmEncoding = AudioFormat.ENCODING_PCM_16BIT;
            if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.N && audioFormat.containsKey(MediaFormat.KEY_PCM_ENCODING)) {
                pcmEncoding = audioFormat.getInteger(MediaFormat.KEY_PCM_ENCODING);
            }

            codec = MediaCodec.createDecoderByType(mime);
            codec.configure(audioFormat, null, null, 0);
            codec.start();

            int maxOutSamples = SAMPLE_RATE * Math.max(8, Math.min(60, maxSeconds));
            short[] outPcm = new short[maxOutSamples];
            int outPos = 0;

            MediaCodec.BufferInfo info = new MediaCodec.BufferInfo();
            boolean sawInputEOS = false;
            boolean sawOutputEOS = false;
            double resamplePos = 0.0;
            double resampleStep = Math.max(1.0, (double) srcRate / (double) SAMPLE_RATE);

            while (!sawOutputEOS && outPos < maxOutSamples) {
                if (!sawInputEOS) {
                    int inIdx = codec.dequeueInputBuffer(10000L);
                    if (inIdx >= 0) {
                        ByteBuffer inBuf = codec.getInputBuffer(inIdx);
                        if (inBuf != null) {
                            int sampleSize = extractor.readSampleData(inBuf, 0);
                            if (sampleSize < 0) {
                                codec.queueInputBuffer(inIdx, 0, 0, 0L, MediaCodec.BUFFER_FLAG_END_OF_STREAM);
                                sawInputEOS = true;
                            } else {
                                codec.queueInputBuffer(inIdx, 0, sampleSize, extractor.getSampleTime(), 0);
                                extractor.advance();
                            }
                        }
                    }
                }
                int outIdx = codec.dequeueOutputBuffer(info, 10000L);
                if (outIdx == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                    MediaFormat newFmt = codec.getOutputFormat();
                    if (newFmt.containsKey(MediaFormat.KEY_SAMPLE_RATE)) srcRate = newFmt.getInteger(MediaFormat.KEY_SAMPLE_RATE);
                    if (newFmt.containsKey(MediaFormat.KEY_CHANNEL_COUNT)) channels = newFmt.getInteger(MediaFormat.KEY_CHANNEL_COUNT);
                    if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.N && newFmt.containsKey(MediaFormat.KEY_PCM_ENCODING)) {
                        pcmEncoding = newFmt.getInteger(MediaFormat.KEY_PCM_ENCODING);
                    }
                    resampleStep = Math.max(0.25, (double) srcRate / (double) SAMPLE_RATE);
                } else if (outIdx >= 0) {
                    ByteBuffer outBuf = codec.getOutputBuffer(outIdx);
                    if (outBuf != null && info.size > 0) {
                        outBuf.position(info.offset);
                        outBuf.limit(info.offset + info.size);
                        ByteBuffer chunkBuf = outBuf.slice().order(ByteOrder.LITTLE_ENDIAN);
                        int chCount = Math.max(1, channels);
                        boolean isFloatPcm = (pcmEncoding == AudioFormat.ENCODING_PCM_FLOAT);
                        int bytesPerFrame = (isFloatPcm ? 4 : 2) * chCount;
                        int numFrames = info.size / Math.max(2, bytesPerFrame);
                        if (numFrames > 0) {
                            float[] mono = new float[numFrames];
                            for (int f = 0; f < numFrames; f++) {
                                double sum = 0.0;
                                for (int c = 0; c < chCount; c++) {
                                    if (isFloatPcm) {
                                        sum += chunkBuf.getFloat();
                                    } else {
                                        sum += chunkBuf.getShort() / 32768.0;
                                    }
                                }
                                mono[f] = (float) (sum / chCount);
                            }
                            while (resamplePos < numFrames - 1 && outPos < maxOutSamples) {
                                int i0 = (int) Math.floor(resamplePos);
                                double frac = resamplePos - i0;
                                double interp = mono[i0] * (1.0 - frac) + mono[Math.min(numFrames - 1, i0 + 1)] * frac;
                                int s = (int) Math.round(interp * 32767.0);
                                if (s > 32767) s = 32767;
                                else if (s < -32768) s = -32768;
                                outPcm[outPos++] = (short) s;
                                resamplePos += resampleStep;
                            }
                            resamplePos -= numFrames;
                            if (resamplePos < 0.0) resamplePos = 0.0;
                        }
                    }
                    codec.releaseOutputBuffer(outIdx, false);
                    if ((info.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) {
                        sawOutputEOS = true;
                    }
                }
            }
            if (outPos <= 0) return null;
            short[] trimmed = new short[outPos];
            System.arraycopy(outPcm, 0, trimmed, 0, outPos);
            return trimmed;
        } catch (Throwable ignored) {
            return null;
        } finally {
            if (codec != null) {
                try { codec.stop(); } catch (Throwable ignored) {}
                try { codec.release(); } catch (Throwable ignored) {}
            }
            if (extractor != null) {
                try { extractor.release(); } catch (Throwable ignored) {}
            }
        }
    }

    public static void verifyOwnerVoiceAsync(Context ctx, VerifyCallback cb) {
        verifyOwnerVoiceAsync(ctx, cb, null);
    }

    public static void verifyOwnerVoiceAsync(Context ctx, VerifyCallback cb, LevelCallback levelCb) {
        if (ctx == null) {
            if (cb != null) MAIN_HANDLER.post(() -> cb.onResult(false, 0.0, "no_context"));
            return;
        }
        final Context appCtx = ctx.getApplicationContext();
        String profileRaw = appCtx.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE).getString(KEY_PROFILE, "");
        JSONArray samples = parseSamplesArray(profileRaw);
        if (samples.length() == 0) {
            if (cb != null) MAIN_HANDLER.post(() -> cb.onResult(true, 1.0, "no_profile"));
            return;
        }
        if (ContextCompat.checkSelfPermission(appCtx, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED || captureBusy) {
            if (cb != null) MAIN_HANDLER.post(() -> cb.onResult(false, 0.0, "mic_unavailable"));
            return;
        }
        AUTH_POOL.execute(() -> {
            captureBusy = true;
            try {
                JarvisBackgroundService.pauseRecognizerForExternalAudio(appCtx);
                int waitLoops = 0;
                while (JarvisBackgroundService.isTtsSpeaking && waitLoops < 22) {
                    try { Thread.sleep(100L); } catch (InterruptedException ignored) {}
                    waitLoops++;
                }
                try { Thread.sleep(220L); } catch (InterruptedException ignored) {}
                short[] rawPcm = captureGuidedVoicePcm(4800L, 1400, levelCb);
                if (rawPcm == null || rawPcm.length < 3200) {
                    if (cb != null) MAIN_HANDLER.post(() -> cb.onResult(false, 0.0, "no_speech"));
                    return;
                }
                VoiceSignature live = extractSignatureFromPcm(rawPcm, rawPcm.length, true);
                double bestScore = (live != null && live.voicedFrames >= 2) ? scoreSignatureAgainstOwner(appCtx, live) : 0.0;
                // Dual-window check: also evaluate cleanest 1.0s tail slice for noisy starts / far-field / whisper tones
                if (rawPcm.length > SAMPLE_RATE) {
                    short[] tail = new short[SAMPLE_RATE];
                    System.arraycopy(rawPcm, rawPcm.length - SAMPLE_RATE, tail, 0, SAMPLE_RATE);
                    VoiceSignature tailSig = extractSignatureFromPcm(tail, tail.length, true);
                    if (tailSig != null && tailSig.voicedFrames >= 2) {
                        double tailScore = scoreSignatureAgainstOwner(appCtx, tailSig);
                        if (tailScore > bestScore) bestScore = tailScore;
                    }
                }
                if ((live == null || live.voicedFrames < 2) && bestScore <= 0.0) {
                    if (cb != null) MAIN_HANDLER.post(() -> cb.onResult(false, 0.0, "no_speech"));
                    return;
                }

                double threshold = getMatchedThreshold(appCtx);
                boolean matched = bestScore >= threshold;
                if (matched) {
                    markOwnerVerifiedNow();
                } else {
                    clearRecentOwnerVerification();
                }
                if (cb != null) {
                    final double finalScore = bestScore;
                    final boolean finalMatch = matched;
                    MAIN_HANDLER.post(() -> cb.onResult(finalMatch, finalScore, finalMatch ? "matched" : "mismatch"));
                }
            } catch (Exception e) {
                if (cb != null) MAIN_HANDLER.post(() -> cb.onResult(false, 0.0, "error"));
            } finally {
                captureBusy = false;
                if (levelCb != null) MAIN_HANDLER.post(() -> levelCb.onLevel(0, "idle"));
                JarvisBackgroundService.resumeRecognizerAfterExternalAudio(appCtx);
            }
        });
    }

    private static double scoreSignatureAgainstOwner(Context ctx, VoiceSignature live) {
        if (ctx == null || live == null) return 0.0;
        String profileRaw = ctx.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE).getString(KEY_PROFILE, "");
        JSONArray samples = parseSamplesArray(profileRaw);
        double bestScore = 0.0;
        double[] sumBands = new double[BAND_FREQS.length];
        double[] sumMel = new double[MEL_CENTERS.length];
        double sumPitch = 0.0;
        double sumZcr = 0.0;
        double sumBright = 0.0;
        double sumHnr = 0.0;
        int validCount = 0;
        int validMelCount = 0;

        for (int s = 0; s < samples.length(); s++) {
            JSONObject stored = samples.optJSONObject(s);
            if (stored == null) continue;
            double storedPitch = stored.optDouble("pitch", 140.0);
            double storedZcr = stored.optDouble("zcr", 0.08);
            double storedBright = stored.optDouble("bright", 0.35);
            double storedHnr = stored.optDouble("hnr", 0.55);
            JSONArray arr = stored.optJSONArray("bands");
            if (arr == null || arr.length() < 6) continue;
            double[] storedBands = resampleBands(arr, BAND_FREQS.length);
            JSONArray cArr = stored.optJSONArray("contrast");
            double[] storedContrast = (cArr != null && cArr.length() == BAND_FREQS.length)
                ? jsonArrayToNormalized(cArr, BAND_FREQS.length)
                : toZeroMeanUnitContrast(storedBands);

            JSONArray melArr = stored.optJSONArray("melBands");
            JSONArray melCArr = stored.optJSONArray("melContrast");
            double[] storedMel = (melArr != null && melArr.length() == MEL_CENTERS.length)
                ? jsonArrayToNormalized(melArr, MEL_CENTERS.length) : null;
            double[] storedMelContrast = (melCArr != null && melCArr.length() == MEL_CENTERS.length)
                ? jsonArrayToNormalized(melCArr, MEL_CENTERS.length)
                : (storedMel != null ? toZeroMeanUnitContrast(storedMel) : null);

            validCount++;
            for (int i = 0; i < BAND_FREQS.length; i++) sumBands[i] += storedBands[i];
            if (storedMel != null) {
                validMelCount++;
                for (int i = 0; i < MEL_CENTERS.length; i++) sumMel[i] += storedMel[i];
            }
            sumPitch += storedPitch;
            sumZcr += storedZcr;
            sumBright += storedBright;
            sumHnr += storedHnr;

            double score = computeSimilarity(
                storedBands, storedContrast, storedMel, storedMelContrast, storedPitch, storedZcr, storedBright, storedHnr,
                live.bands, live.contrast, live.melBands, live.melContrast, live.pitchHz, live.zcr, live.brightness, live.harmonicity
            );
            if (score > bestScore) {
                bestScore = score;
            }
        }

        if (validCount >= 2) {
            double normSq = 0.0;
            double[] avgBands = new double[BAND_FREQS.length];
            for (int i = 0; i < BAND_FREQS.length; i++) {
                avgBands[i] = sumBands[i] / validCount;
                normSq += avgBands[i] * avgBands[i];
            }
            double norm = Math.sqrt(Math.max(1e-8, normSq));
            for (int i = 0; i < BAND_FREQS.length; i++) avgBands[i] /= norm;
            double[] avgContrast = toZeroMeanUnitContrast(avgBands);

            double[] avgMel = null;
            double[] avgMelContrast = null;
            if (validMelCount >= 2) {
                avgMel = new double[MEL_CENTERS.length];
                double mSq = 0.0;
                for (int i = 0; i < MEL_CENTERS.length; i++) {
                    avgMel[i] = sumMel[i] / validMelCount;
                    mSq += avgMel[i] * avgMel[i];
                }
                double mNorm = Math.sqrt(Math.max(1e-8, mSq));
                for (int i = 0; i < MEL_CENTERS.length; i++) avgMel[i] /= mNorm;
                avgMelContrast = toZeroMeanUnitContrast(avgMel);
            }

            double centroidScore = computeSimilarity(
                avgBands, avgContrast, avgMel, avgMelContrast, sumPitch / validCount, sumZcr / validCount, sumBright / validCount, sumHnr / validCount,
                live.bands, live.contrast, live.melBands, live.melContrast, live.pitchHz, live.zcr, live.brightness, live.harmonicity
            );
            if (centroidScore > bestScore) {
                bestScore = centroidScore;
            }
        }
        return bestScore;
    }

    private static class VoiceSignature {
        double pitchHz;
        double zcr;
        double brightness;
        double harmonicity;
        double[] bands;
        double[] contrast;
        double[] melBands;
        double[] melContrast;
        int voicedFrames;
    }

    private static VoiceSignature captureGuidedVoiceSignature(long maxWaitMs, int captureMs, LevelCallback levelCb) {
        short[] pcm = captureGuidedVoicePcm(maxWaitMs, captureMs, levelCb);
        if (pcm == null || pcm.length < 3200) return null;
        return extractSignatureFromPcm(pcm, pcm.length, true);
    }

    private static short[] captureGuidedVoicePcm(long maxWaitMs, int captureMs, LevelCallback levelCb) {
        int minBuf = AudioRecord.getMinBufferSize(
            SAMPLE_RATE,
            AudioFormat.CHANNEL_IN_MONO,
            AudioFormat.ENCODING_PCM_16BIT
        );
        if (minBuf <= 0) minBuf = 3200;
        int bufBytes = Math.max(minBuf, 4096);

        AudioRecord recorder = null;
        AcousticEchoCanceler aec = null;
        AutomaticGainControl agc = null;
        NoiseSuppressor ns = null;
        try {
            int[] sources = new int[]{
                MediaRecorder.AudioSource.CAMCORDER,
                MediaRecorder.AudioSource.MIC,
                MediaRecorder.AudioSource.VOICE_RECOGNITION
            };
            for (int src : sources) {
                try {
                    AudioRecord candidate = new AudioRecord(
                        src,
                        SAMPLE_RATE,
                        AudioFormat.CHANNEL_IN_MONO,
                        AudioFormat.ENCODING_PCM_16BIT,
                        bufBytes
                    );
                    if (candidate.getState() == AudioRecord.STATE_INITIALIZED) {
                        recorder = candidate;
                        break;
                    } else {
                        candidate.release();
                    }
                } catch (Exception ignored) {
                }
            }
            if (recorder == null || recorder.getState() != AudioRecord.STATE_INITIALIZED) {
                return null;
            }
            try {
                int sessionId = recorder.getAudioSessionId();
                if (AcousticEchoCanceler.isAvailable()) {
                    aec = AcousticEchoCanceler.create(sessionId);
                    if (aec != null) aec.setEnabled(true);
                }
                if (AutomaticGainControl.isAvailable()) {
                    agc = AutomaticGainControl.create(sessionId);
                    if (agc != null) agc.setEnabled(true);
                }
                if (NoiseSuppressor.isAvailable()) {
                    ns = NoiseSuppressor.create(sessionId);
                    if (ns != null) ns.setEnabled(true);
                }
            } catch (Throwable ignored) {
            }

            int frameSamples = 320; // 20ms @ 16kHz
            int preRollSamplesLen = SAMPLE_RATE / 4; // 250ms pre-roll
            int captureSamplesTarget = (SAMPLE_RATE * captureMs) / 1000;
            short[] preRoll = new short[preRollSamplesLen];
            int preRollPos = 0;
            int preRollCollected = 0;
            short[] captured = new short[preRollSamplesLen + captureSamplesTarget + 1600];
            int capturedOffset = 0;

            short[] frame = new short[frameSamples];
            recorder.startRecording();
            if (recorder.getRecordingState() != AudioRecord.RECORDSTATE_RECORDING) {
                return null;
            }

            long startMs = System.currentTimeMillis();
            boolean triggered = false;
            int speechStreak = 0;
            double noiseFloor = 0.0008;
            int warmup = 4; // 80ms
            long lastEmitMs = 0L;
            short[] loudestFallback = new short[Math.min(captured.length, SAMPLE_RATE * 3)];
            int loudestOffset = 0;
            double maxObservedRms = 0.0;

            while (System.currentTimeMillis() - startMs < maxWaitMs + captureMs) {
                int read = recorder.read(frame, 0, frame.length);
                if (read <= 0) break;

                double sumSq = 0.0;
                double peak = 0.0;
                for (int i = 0; i < read; i++) {
                    double v = frame[i] / 32768.0;
                    double av = v < 0 ? -v : v;
                    if (av > peak) peak = av;
                    sumSq += v * v;
                }
                double rms = Math.sqrt(sumSq / read);
                if (rms > maxObservedRms) maxObservedRms = rms;

                if (warmup > 0) {
                    warmup--;
                    noiseFloor = noiseFloor * 0.7 + Math.max(0.00025, rms) * 0.3;
                    continue;
                }

                for (int i = 0; i < read; i++) {
                    loudestFallback[loudestOffset % loudestFallback.length] = frame[i];
                    loudestOffset++;
                }

                long now = System.currentTimeMillis();
                if (levelCb != null && (now - lastEmitMs) >= 65L) {
                    lastEmitMs = now;
                    int pct = (int) Math.round(Math.min(100.0, Math.max(4.0, rms * 1450.0)));
                    final String phaseStr = triggered ? "recording" : "waiting";
                    MAIN_HANDLER.post(() -> levelCb.onLevel(pct, phaseStr));
                }

                if (!triggered) {
                    for (int i = 0; i < read; i++) {
                        preRoll[preRollPos] = frame[i];
                        preRollPos = (preRollPos + 1) % preRollSamplesLen;
                        if (preRollCollected < preRollSamplesLen) preRollCollected++;
                    }
                    double onsetThresh = Math.max(0.00095, Math.min(0.018, noiseFloor * 1.90));
                    if (rms > onsetThresh || peak > onsetThresh * 2.4) {
                        speechStreak++;
                        if (speechStreak >= 2) {
                            triggered = true;
                            int startIdx = (preRollPos - preRollCollected + preRollSamplesLen) % preRollSamplesLen;
                            for (int i = 0; i < preRollCollected && capturedOffset < captured.length; i++) {
                                captured[capturedOffset++] = preRoll[(startIdx + i) % preRollSamplesLen];
                            }
                            if (levelCb != null) MAIN_HANDLER.post(() -> levelCb.onLevel(80, "recording"));
                        }
                    } else {
                        speechStreak = 0;
                        if (rms > 0.0001) {
                            noiseFloor = noiseFloor * 0.92 + rms * 0.08;
                        }
                        if (now - startMs >= maxWaitMs) {
                            break;
                        }
                    }
                } else {
                    for (int i = 0; i < read && capturedOffset < captured.length; i++) {
                        captured[capturedOffset++] = frame[i];
                    }
                    if (capturedOffset >= preRollSamplesLen + captureSamplesTarget) {
                        break;
                    }
                }
            }

            if (!triggered || capturedOffset < 4000) {
                if (maxObservedRms > 0.0004 && loudestOffset >= 4800) {
                    int usable = Math.min(loudestFallback.length, loudestOffset);
                    short[] outFb = new short[usable];
                    System.arraycopy(loudestFallback, 0, outFb, 0, usable);
                    normalizeSoftAudioInPlace(outFb, usable);
                    return outFb;
                }
                return null;
            }

            short[] outCap = new short[capturedOffset];
            System.arraycopy(captured, 0, outCap, 0, capturedOffset);
            normalizeSoftAudioInPlace(outCap, capturedOffset);
            return outCap;
        } catch (Throwable ignored) {
            return null;
        } finally {
            if (aec != null) { try { aec.release(); } catch (Exception ignored) {} }
            if (agc != null) { try { agc.release(); } catch (Exception ignored) {} }
            if (ns != null) { try { ns.release(); } catch (Exception ignored) {} }
            if (recorder != null) {
                try { recorder.stop(); } catch (Exception ignored) {}
                try { recorder.release(); } catch (Exception ignored) {}
            }
        }
    }

    private static void normalizeSoftAudioInPlace(short[] samples, int count) {
        if (samples == null || count <= 0) return;
        int peak = 0;
        for (int i = 0; i < count; i++) {
            int av = Math.abs((int) samples[i]);
            if (av > peak) peak = av;
        }
        if (peak > 25 && peak < 10000) {
            double gain = Math.min(8.0, 12000.0 / peak);
            for (int i = 0; i < count; i++) {
                double boosted = samples[i] * gain;
                int scaled = (int) Math.round(boosted);
                if (scaled > 32767) scaled = 32767;
                else if (scaled < -32768) scaled = -32768;
                samples[i] = (short) scaled;
            }
        }
    }

    private static double[] applySiriVocalClarityFilter(short[] samples, int count, int startSample) {
        double[] clean = new double[count];
        double prevIn = 0.0;
        double prevHp = 0.0;
        double prevPre = 0.0;
        for (int i = startSample; i < count; i++) {
            double x = samples[i] / 32768.0;
            // 1. 90Hz High-Pass Filter strips room fan, AC, and pocket rumble
            double hp = 0.965 * (prevHp + x - prevIn);
            prevIn = x;
            prevHp = hp;
            // 2. Balanced Siri Vocal Pre-Emphasis (0.68) preserves distance-invariant vowel formants
            double emphasized = hp - 0.68 * prevPre;
            prevPre = hp;
            clean[i] = emphasized;
        }
        return clean;
    }

    private static double[] resampleBands(JSONArray arr, int targetLen) {
        double[] out = new double[targetLen];
        int srcLen = arr.length();
        if (srcLen == targetLen) {
            for (int i = 0; i < targetLen; i++) out[i] = arr.optDouble(i, 0.0);
            return out;
        }
        double normSq = 0.0;
        for (int i = 0; i < targetLen; i++) {
            double pos = (i * (srcLen - 1.0)) / Math.max(1.0, targetLen - 1.0);
            int lo = (int) Math.floor(pos);
            int hi = Math.min(srcLen - 1, lo + 1);
            double frac = pos - lo;
            out[i] = arr.optDouble(lo, 0.0) * (1.0 - frac) + arr.optDouble(hi, 0.0) * frac;
            normSq += out[i] * out[i];
        }
        double norm = Math.sqrt(Math.max(1e-8, normSq));
        for (int i = 0; i < targetLen; i++) out[i] /= norm;
        return out;
    }

    private static double[] jsonArrayToNormalized(JSONArray arr, int len) {
        double[] out = new double[len];
        double normSq = 0.0;
        for (int i = 0; i < len; i++) {
            out[i] = arr.optDouble(i, 0.0);
            normSq += out[i] * out[i];
        }
        double norm = Math.sqrt(Math.max(1e-8, normSq));
        for (int i = 0; i < len; i++) out[i] /= norm;
        return out;
    }

    private static double[] toZeroMeanUnitContrast(double[] bands) {
        double[] out = new double[bands.length];
        double mean = 0.0;
        for (double v : bands) mean += v;
        mean /= Math.max(1, bands.length);
        double normSq = 0.0;
        for (int i = 0; i < bands.length; i++) {
            out[i] = bands[i] - mean;
            normSq += out[i] * out[i];
        }
        double norm = Math.sqrt(Math.max(1e-8, normSq));
        for (int i = 0; i < out.length; i++) out[i] /= norm;
        return out;
    }

    private static VoiceSignature extractSignatureFromPcm(short[] samples, int count, boolean skipLeadTrim) {
        int startSample = skipLeadTrim ? 0 : Math.min(count, 1600); // Skip initial 100ms click
        int frameLen = 400; // 25ms @ 16kHz
        int hop = 200; // 12.5ms hop
        int numFrames = Math.max(0, (count - startSample - frameLen) / hop);
        if (numFrames <= 0) return null;

        double[] clarityPcm = applySiriVocalClarityFilter(samples, count, startSample);

        double[] frameRms = new double[numFrames];
        double minRms = Double.MAX_VALUE;
        double peakFrameRms = 0.0;
        for (int f = 0; f < numFrames; f++) {
            int sIdx = startSample + f * hop;
            double sumSq = 0.0;
            for (int i = 0; i < frameLen; i++) {
                double v = clarityPcm[sIdx + i];
                sumSq += v * v;
            }
            double rms = Math.sqrt(sumSq / frameLen);
            frameRms[f] = rms;
            if (rms > 0.00035 && rms < minRms) minRms = rms;
            if (rms > peakFrameRms) peakFrameRms = rms;
        }
        if (minRms == Double.MAX_VALUE) minRms = 0.0009;
        // Select top-40% energetic speech frames so quiet pauses / college chatter never dilute the voiceprint
        double[] sortedRms = frameRms.clone();
        java.util.Arrays.sort(sortedRms);
        double top40Thresh = sortedRms[Math.max(0, (int) Math.floor(numFrames * 0.60))];
        double speechThresh = Math.max(0.0020, Math.min(0.055, Math.max(peakFrameRms * 0.28, top40Thresh * 0.85)));
        int passCount = 0;
        for (int f = 0; f < numFrames; f++) {
            if (frameRms[f] >= speechThresh) passCount++;
        }
        if (passCount < 4) {
            speechThresh = Math.max(0.0012, Math.min(0.032, Math.max(minRms * 1.45, peakFrameRms * 0.18)));
        }

        double[] bandSums = new double[BAND_FREQS.length];
        double[] melSums = new double[MEL_CENTERS.length];
        double[] pitchList = new double[numFrames];
        int pitchCount = 0;
        double hnrSum = 0.0;
        double zcrSum = 0.0;
        double brightSum = 0.0;
        int voiced = 0;

        for (int f = 0; f < numFrames; f++) {
            if (frameRms[f] < speechThresh) continue;
            voiced++;
            int sIdx = startSample + f * hop;
            double frameGain = Math.min(5.0, Math.max(0.35, 0.06 / Math.max(1e-4, frameRms[f])));

            int zc = 0;
            double prev = clarityPcm[sIdx];
            for (int i = 2; i < frameLen; i += 2) {
                double cur = clarityPcm[sIdx + i];
                if ((cur >= 0 && prev < 0) || (cur < 0 && prev >= 0)) zc++;
                prev = cur;
            }
            zcrSum += (double) (zc * 2) / frameLen;

            double lowEnergy = 0.0;
            double highEnergy = 0.0;
            for (int b = 0; b < BAND_FREQS.length; b++) {
                double e = goertzelPower(clarityPcm, sIdx, frameLen, BAND_FREQS[b], frameGain);
                double logE = Math.log1p(e * 85.0);
                bandSums[b] += logE;
                if (b <= 3) lowEnergy += e;
                else highEnergy += e;
            }
            for (int m = 0; m < MEL_CENTERS.length; m++) {
                double eMel = wideBandMelPower(clarityPcm, sIdx, frameLen, MEL_CENTERS[m], frameGain);
                melSums[m] += Math.log1p(eMel * 90.0);
            }
            brightSum += (lowEnergy + highEnergy) > 1e-6 ? (highEnergy / (lowEnergy + highEnergy)) : 0.35;

            if ((voiced % 2) == 1) {
                double[] pitchRes = estimatePitchAndHnr(clarityPcm, sIdx, frameLen);
                if (pitchRes[0] > 65.0 && pitchRes[0] < 395.0) {
                    pitchList[pitchCount++] = pitchRes[0];
                    hnrSum += pitchRes[1];
                }
            }
        }

        if (voiced < 2) return null;

        double[] bands = new double[BAND_FREQS.length];
        double normSq = 0.0;
        for (int b = 0; b < BAND_FREQS.length; b++) {
            bands[b] = bandSums[b] / voiced;
            normSq += bands[b] * bands[b];
        }
        double norm = Math.sqrt(Math.max(1e-8, normSq));
        for (int b = 0; b < BAND_FREQS.length; b++) {
            bands[b] /= norm;
        }

        double[] melBands = new double[MEL_CENTERS.length];
        double melNormSq = 0.0;
        for (int m = 0; m < MEL_CENTERS.length; m++) {
            melBands[m] = melSums[m] / voiced;
            melNormSq += melBands[m] * melBands[m];
        }
        double melNorm = Math.sqrt(Math.max(1e-8, melNormSq));
        for (int m = 0; m < MEL_CENTERS.length; m++) {
            melBands[m] /= melNorm;
        }

        double medianPitch = 145.0;
        if (pitchCount > 0) {
            java.util.Arrays.sort(pitchList, 0, pitchCount);
            medianPitch = pitchList[pitchCount / 2];
        }

        VoiceSignature sig = new VoiceSignature();
        sig.voicedFrames = voiced;
        sig.bands = bands;
        sig.contrast = toZeroMeanUnitContrast(bands);
        sig.melBands = melBands;
        sig.melContrast = toZeroMeanUnitContrast(melBands);
        sig.zcr = zcrSum / voiced;
        sig.brightness = brightSum / voiced;
        sig.pitchHz = medianPitch;
        sig.harmonicity = pitchCount > 0 ? (hnrSum / pitchCount) : 0.55;
        return sig;
    }

    private static double wideBandMelPower(double[] samples, int offset, int len, int centerFreq, double gain) {
        int bw = Math.max(36, (int) Math.round(centerFreq * 0.14));
        int fLo = Math.max(85, centerFreq - bw);
        int fHi = Math.min(7200, centerFreq + bw);
        double pCenter = goertzelPower(samples, offset, len, centerFreq, gain);
        double pLo = goertzelPower(samples, offset, len, fLo, gain);
        double pHi = goertzelPower(samples, offset, len, fHi, gain);
        return (pCenter * 0.50) + (pLo * 0.25) + (pHi * 0.25);
    }

    private static double goertzelPower(double[] samples, int offset, int len, int targetFreq, double gain) {
        double omega = (2.0 * Math.PI * targetFreq) / SAMPLE_RATE;
        double coeff = 2.0 * Math.cos(omega);
        double q1 = 0.0;
        double q2 = 0.0;
        for (int i = 0; i < len; i++) {
            double x = samples[offset + i] * gain;
            double q0 = coeff * q1 - q2 + x;
            q2 = q1;
            q1 = q0;
        }
        double power = q1 * q1 + q2 * q2 - q1 * q2 * coeff;
        return Math.max(0.0, power / (len * len));
    }

    private static double[] estimatePitchAndHnr(double[] samples, int offset, int len) {
        int minLag = 42;  // ~380 Hz
        int maxLag = Math.min(213, len / 2); // ~75 Hz
        double bestCorr = 0.0;
        int bestLag = 0;

        double r0 = 0.0;
        for (int i = 0; i < len - maxLag; i += 2) {
            double v = samples[offset + i];
            r0 += v * v;
        }
        if (r0 < 1e-6) return new double[]{ -1.0, 0.0 };

        for (int lag = minLag; lag <= maxLag; lag += 2) {
            double num = 0.0;
            double e2 = 0.0;
            int n = len - lag;
            for (int i = 0; i < n; i += 2) {
                double a = samples[offset + i];
                double b = samples[offset + i + lag];
                num += a * b;
                e2 += b * b;
            }
            double denom = Math.sqrt(Math.max(1e-9, r0 * e2));
            double corr = num / denom;
            if (corr > bestCorr) {
                bestCorr = corr;
                bestLag = lag;
            }
        }
        if (bestCorr >= 0.36 && bestLag > 0) {
            return new double[]{ (double) SAMPLE_RATE / bestLag, bestCorr };
        }
        return new double[]{ -1.0, bestCorr };
    }

    private static double[] removeSpectralTiltUnit(double[] vec) {
        int n = vec.length;
        double[] out = new double[n];
        double mean = 0.0;
        for (int i = 0; i < n; i++) mean += vec[i];
        mean /= Math.max(1, n);
        // Fit & subtract linear spectral tilt so soft/whisper/sleepy vs loud/angry voices share the same vocal-tract shape
        double xMean = (n - 1.0) / 2.0;
        double num = 0.0;
        double den = 0.0;
        for (int i = 0; i < n; i++) {
            double dx = i - xMean;
            num += dx * (vec[i] - mean);
            den += dx * dx;
        }
        double slope = den > 1e-8 ? (num / den) : 0.0;
        double normSq = 0.0;
        for (int i = 0; i < n; i++) {
            out[i] = (vec[i] - mean) - slope * (i - xMean);
            normSq += out[i] * out[i];
        }
        double norm = Math.sqrt(Math.max(1e-8, normSq));
        for (int i = 0; i < n; i++) out[i] /= norm;
        return out;
    }

    private static double computeSimilarity(
        double[] storedBands, double[] storedContrast, double[] storedMel, double[] storedMelContrast,
        double storedPitch, double storedZcr, double storedBright, double storedHnr,
        double[] liveBands, double[] liveContrast, double[] liveMel, double[] liveMelContrast,
        double livePitch, double liveZcr, double liveBright, double liveHnr
    ) {
        double dot = 0.0;
        double contrastDot = 0.0;
        double[] sTilt = removeSpectralTiltUnit(storedBands);
        double[] lTilt = removeSpectralTiltUnit(liveBands);
        double tiltDot = 0.0;
        for (int i = 0; i < storedBands.length; i++) {
            dot += storedBands[i] * liveBands[i];
            contrastDot += storedContrast[i] * liveContrast[i];
            tiltDot += sTilt[i] * lTilt[i];
        }
        double spectralSim = Math.max(0.0, Math.min(1.0, dot));
        double contrastSim = Math.max(0.0, Math.min(1.0, (contrastDot * 0.45) + (tiltDot * 0.55)));

        if (storedMel != null && liveMel != null && storedMelContrast != null && liveMelContrast != null
                && storedMel.length == liveMel.length) {
            double mDot = 0.0;
            double mCDot = 0.0;
            double[] sMelTilt = removeSpectralTiltUnit(storedMel);
            double[] lMelTilt = removeSpectralTiltUnit(liveMel);
            double mTiltDot = 0.0;
            for (int i = 0; i < storedMel.length; i++) {
                mDot += storedMel[i] * liveMel[i];
                mCDot += storedMelContrast[i] * liveMelContrast[i];
                mTiltDot += sMelTilt[i] * lMelTilt[i];
            }
            double melSpectralSim = Math.max(0.0, Math.min(1.0, mDot));
            double melContrastSim = Math.max(0.0, Math.min(1.0, (mCDot * 0.42) + (mTiltDot * 0.58)));
            contrastSim = (melContrastSim * 0.72) + (contrastSim * 0.28);
            spectralSim = (melSpectralSim * 0.68) + (spectralSim * 0.32);
        }

        // Low pitch & spectral-tilt sensitivity so angry, laughing, whispering, sleepy, or loud emotional shifts never reject the true owner
        double semitones = 12.0 * Math.abs(Math.log(Math.max(55.0, livePitch) / Math.max(55.0, storedPitch))) / Math.log(2.0);
        double pitchSim = Math.exp(-semitones / 34.0);
        double zcrSim = Math.exp(-Math.abs(storedZcr - liveZcr) / 0.28);
        double brightSim = Math.exp(-Math.abs(storedBright - liveBright) / 0.85);
        double hnrSim = Math.exp(-Math.abs(storedHnr - liveHnr) / 0.85);
        // Vocal-tract formant contrast stays dominant so owner emotions match while strangers stay blocked
        double score = (contrastSim * 0.66) + (spectralSim * 0.24) + (pitchSim * 0.04) + (brightSim * 0.02) + (zcrSim * 0.02) + (hnrSim * 0.02);
        if (contrastSim < 0.26) {
            score *= 0.78;
        }
        return score;
    }
}
`;
fs.writeFileSync(voiceAuthPath, voiceAuthCode);

// 3a-2. Generate JarvisFaceAuth.java (pure built-in Android Bitmap + FaceDetector; ZERO extra Gradle dependencies)
const faceAuthPath = path.join(javaDir, 'JarvisFaceAuth.java');
const faceAuthCode = `package com.jarvis.assistant;

import android.Manifest;
import android.content.Context;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.ImageFormat;
import android.graphics.Matrix;
import android.graphics.PointF;
import android.hardware.camera2.CameraCaptureSession;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraDevice;
import android.hardware.camera2.CameraManager;
import android.hardware.camera2.CaptureRequest;
import android.media.FaceDetector;
import android.media.Image;
import android.media.ImageReader;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.Looper;
import android.util.Base64;
import android.view.Surface;
import androidx.core.content.ContextCompat;
import java.nio.ByteBuffer;
import java.util.Collections;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.JSONArray;
import org.json.JSONObject;

public class JarvisFaceAuth {
    public interface AutoUnlockCallback {
        void onResult(boolean matched, int score, String reason);
    }

    private interface FaceReport {
        void report(JSONObject resObj, String fallbackReason);
    }

    private static final String PREF_NAME = "jarvis_face_auth";
    private static final String KEY_VECTOR = "owner_face_vector";
    private static final String KEY_VECTORS = "owner_face_vectors";
    private static final String KEY_ENABLED = "face_wake_unlock_enabled";
    private static final int MAX_SAVED_POSES = 5;
    private static final int GRID_SIZE = 8; // 8x8 oval-weighted luminance + R-G + B-Y + edge = 256 normalized dims
    private static volatile long lastAutoScanAttemptMs = 0L;
    private static final AtomicBoolean autoScanRunning = new AtomicBoolean(false);

    public static boolean hasOwnerFace(Context ctx) {
        if (ctx == null) return false;
        android.content.SharedPreferences sp = ctx.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE);
        String multi = sp.getString(KEY_VECTORS, "");
        if (multi != null && multi.length() > 30) return true;
        String raw = sp.getString(KEY_VECTOR, "");
        return raw != null && raw.length() > 20;
    }

    public static boolean isFaceWakeUnlockEnabled(Context ctx) {
        if (ctx == null) return false;
        return ctx.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE).getBoolean(KEY_ENABLED, false);
    }

    public static boolean setFaceWakeUnlockEnabled(Context ctx, boolean enabled) {
        if (ctx == null) return false;
        ctx.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE).edit().putBoolean(KEY_ENABLED, enabled).apply();
        return true;
    }

    public static boolean clearOwnerFace(Context ctx) {
        if (ctx == null) return false;
        ctx.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE).edit()
            .remove(KEY_VECTOR)
            .remove(KEY_VECTORS)
            .putBoolean(KEY_ENABLED, false)
            .apply();
        return true;
    }

    private static Bitmap downscaleBitmap(Bitmap bmp, int maxDim) {
        if (bmp == null) return null;
        int w = bmp.getWidth();
        int h = bmp.getHeight();
        if (w <= maxDim && h <= maxDim) return bmp;
        float scale = Math.min((float) maxDim / w, (float) maxDim / h);
        int nw = Math.max(32, Math.round(w * scale));
        int nh = Math.max(32, Math.round(h * scale));
        Bitmap scaled = Bitmap.createScaledBitmap(bmp, nw, nh, true);
        if (scaled != bmp) bmp.recycle();
        return scaled;
    }

    private static Bitmap decodeDataUrl(String dataUrl) {
        if (dataUrl == null || dataUrl.trim().isEmpty()) return null;
        try {
            String clean = dataUrl.trim();
            int comma = clean.indexOf(',');
            if (comma >= 0) clean = clean.substring(comma + 1);
            byte[] bytes = Base64.decode(clean, Base64.DEFAULT);
            BitmapFactory.Options opts = new BitmapFactory.Options();
            opts.inPreferredConfig = Bitmap.Config.RGB_565;
            return downscaleBitmap(BitmapFactory.decodeByteArray(bytes, 0, bytes.length, opts), 320);
        } catch (Throwable ignored) {
            return null;
        }
    }

    private static Bitmap rotateCopy(Bitmap src, float deg) {
        Matrix mx = new Matrix();
        mx.postRotate(deg);
        Bitmap out = Bitmap.createBitmap(src, 0, 0, src.getWidth(), src.getHeight(), mx, true);
        if (out.getWidth() % 2 != 0) {
            Bitmap even = Bitmap.createScaledBitmap(out, Math.max(16, out.getWidth() - 1), out.getHeight(), true);
            if (even != out && out != src) out.recycle();
            out = even;
        }
        return out;
    }

    private static Bitmap tryDetectAndCropEyes(Bitmap rgb565, boolean applyLowLightLift, float[] angles) {
        double avgLum = estimateMeanLuminance(rgb565);
        boolean shouldLift = applyLowLightLift && avgLum < 0.22 && avgLum > 0.01;
        float gain = avgLum < 0.12 ? 2.4f : 1.75f;
        for (float angle : angles) {
            Bitmap base = (angle == 0f) ? rgb565 : rotateCopy(rgb565, angle);
            if (base == null) continue;
            Bitmap detectBmp = shouldLift ? liftLowLightCopy(base, gain) : base;
            try {
                FaceDetector detector = new FaceDetector(detectBmp.getWidth(), detectBmp.getHeight(), 1);
                FaceDetector.Face[] faces = new FaceDetector.Face[1];
                int n = detector.findFaces(detectBmp, faces);
                if (n > 0 && faces[0] != null) {
                    PointF mid = new PointF();
                    faces[0].getMidPoint(mid);
                    float eyeDist = faces[0].eyesDistance();
                    // Tighter eye-centered crop excludes pillows, bedsheets, and walls when lying down
                    int side = Math.max(32, Math.round(eyeDist * 2.25f));
                    int left = Math.max(0, Math.round(mid.x - side / 2f));
                    int top = Math.max(0, Math.round(mid.y - side * 0.42f));
                    int cw = Math.min(side, base.getWidth() - left);
                    int ch = Math.min(side, base.getHeight() - top);
                    if (cw >= 24 && ch >= 24) {
                        Bitmap crop = Bitmap.createBitmap(base, left, top, cw, ch);
                        if (detectBmp != base) detectBmp.recycle();
                        if (base != rgb565) base.recycle();
                        return crop;
                    }
                }
            } catch (Throwable ignored) {}
            if (detectBmp != base) detectBmp.recycle();
            if (base != rgb565) base.recycle();
        }
        return null;
    }

    private static float[] extractFaceDescriptor(Bitmap input, boolean[] faceFoundOut) {
        if (input == null) return null;
        Bitmap work = input;
        if (work.getWidth() % 2 != 0) {
            work = Bitmap.createScaledBitmap(work, Math.max(16, work.getWidth() - 1), work.getHeight(), true);
        }
        Bitmap crop = null;
        boolean found = false;
        Bitmap rgb565 = null;
        try {
            rgb565 = work.getConfig() == Bitmap.Config.RGB_565 ? work : work.copy(Bitmap.Config.RGB_565, false);
            if (rgb565 != null) {
                // First check upright, then tilted/lying-down angles (-18, +18, 90, -90 deg)
                crop = tryDetectAndCropEyes(rgb565, true, new float[]{ 0f, -18f, 18f, 90f, -90f });
                if (crop != null) found = true;
            }
        } catch (Throwable ignored) {}
        if (faceFoundOut != null && faceFoundOut.length > 0) faceFoundOut[0] = found;
        if (crop == null) {
            int minS = Math.min(work.getWidth(), work.getHeight());
            int x = (work.getWidth() - minS) / 2;
            int y = Math.max(0, (work.getHeight() - minS) / 3);
            crop = Bitmap.createBitmap(work, x, Math.min(y, work.getHeight() - minS), minS, minS);
        }
        if (rgb565 != null && rgb565 != work && crop != rgb565) {
            try { rgb565.recycle(); } catch (Throwable ignored) {}
        }
        Bitmap small = Bitmap.createScaledBitmap(crop, GRID_SIZE, GRID_SIZE, true);
        if (crop != work && crop != small) {
            try { crop.recycle(); } catch (Throwable ignored) {}
        }
        if (work != input && work != small) {
            try { work.recycle(); } catch (Throwable ignored) {}
        }
        int dim = GRID_SIZE * GRID_SIZE;
        float[] vec = new float[dim * 4];
        float[] weights = new float[dim];
        float lumSum = 0f;
        float weightSum = 0f;
        float[] lum = new float[dim];
        float center = (GRID_SIZE - 1) / 2f;
        for (int y = 0; y < GRID_SIZE; y++) {
            for (int x = 0; x < GRID_SIZE; x++) {
                int idx = y * GRID_SIZE + x;
                // Smooth oval mask weights eyes/brow/nose heavily while ignoring pillow/wall corners
                float nx = (x - center) / center;
                float ny = (y - center) / center;
                float rSq = nx * nx + ny * ny;
                float w = rSq > 0.90f ? 0.35f : (rSq > 0.55f ? 0.72f : 1.0f);
                weights[idx] = w;
                int p = small.getPixel(x, y);
                float r = ((p >> 16) & 0xff) / 255f;
                float g = ((p >> 8) & 0xff) / 255f;
                float b = (p & 0xff) / 255f;
                float l = 0.299f * r + 0.587f * g + 0.114f * b;
                lum[idx] = l;
                lumSum += l * w;
                weightSum += w;
                vec[dim + idx] = (r - g) * w;
                vec[dim * 2 + idx] = ((0.5f * (r + g)) - b) * w;
            }
        }
        if (small != input) {
            try { small.recycle(); } catch (Throwable ignored) {}
        }
        float meanLum = weightSum > 0f ? (lumSum / weightSum) : 0.5f;
        for (int y = 0; y < GRID_SIZE; y++) {
            for (int x = 0; x < GRID_SIZE; x++) {
                int idx = y * GRID_SIZE + x;
                float w = weights[idx];
                vec[idx] = (lum[idx] - meanLum) * w;
                float right = x + 1 < GRID_SIZE ? lum[idx + 1] : lum[idx];
                float down = y + 1 < GRID_SIZE ? lum[idx + GRID_SIZE] : lum[idx];
                vec[dim * 3 + idx] = (Math.abs(right - lum[idx]) + Math.abs(down - lum[idx])) * w;
            }
        }
        double normSq = 0.0;
        for (float v : vec) normSq += v * v;
        double norm = Math.sqrt(Math.max(1e-8, normSq));
        for (int i = 0; i < vec.length; i++) vec[i] = (float) (vec[i] / norm);
        return vec;
    }

    private static double estimateMeanLuminance(Bitmap bmp) {
        if (bmp == null) return 0.5;
        int w = bmp.getWidth();
        int h = bmp.getHeight();
        int stepX = Math.max(1, w / 16);
        int stepY = Math.max(1, h / 16);
        double sum = 0.0;
        int count = 0;
        for (int y = 0; y < h; y += stepY) {
            for (int x = 0; x < w; x += stepX) {
                int p = bmp.getPixel(x, y);
                float r = ((p >> 16) & 0xff) / 255f;
                float g = ((p >> 8) & 0xff) / 255f;
                float b = (p & 0xff) / 255f;
                sum += 0.299f * r + 0.587f * g + 0.114f * b;
                count++;
            }
        }
        return count > 0 ? (sum / count) : 0.5;
    }

    private static Bitmap liftLowLightCopy(Bitmap src, float gain) {
        int w = src.getWidth();
        int h = src.getHeight();
        Bitmap out = Bitmap.createBitmap(w, h, Bitmap.Config.RGB_565);
        int[] row = new int[w];
        for (int y = 0; y < h; y++) {
            src.getPixels(row, 0, w, 0, y, w, 1);
            for (int x = 0; x < w; x++) {
                int p = row[x];
                int r = Math.min(255, Math.round(((p >> 16) & 0xff) * gain));
                int g = Math.min(255, Math.round(((p >> 8) & 0xff) * gain));
                int b = Math.min(255, Math.round((p & 0xff) * gain));
                row[x] = 0xFF000000 | (r << 16) | (g << 8) | b;
            }
            out.setPixels(row, 0, w, 0, y, w, 1);
        }
        return out;
    }

    private static double dotProduct(float[] live, JSONArray storedArr) {
        if (live == null || storedArr == null || storedArr.length() != live.length) return -1.0;
        double dot = 0.0;
        for (int i = 0; i < live.length; i++) dot += live[i] * storedArr.optDouble(i, 0.0);
        return dot;
    }

    public static String saveOwnerFaceBase64(Context ctx, String dataUrl) {
        JSONObject out = new JSONObject();
        try {
            if (ctx == null) { out.put("ok", false); out.put("reason", "no_context"); return out.toString(); }
            Bitmap bmp = decodeDataUrl(dataUrl);
            if (bmp == null) { out.put("ok", false); out.put("reason", "decode_failed"); return out.toString(); }
            boolean[] found = new boolean[1];
            float[] vec = extractFaceDescriptor(bmp, found);
            try { bmp.recycle(); } catch (Throwable ignored) {}
            if (vec == null) { out.put("ok", false); out.put("reason", "extract_failed"); return out.toString(); }
            JSONArray arr = new JSONArray();
            for (float v : vec) arr.put(Math.round(v * 10000.0) / 10000.0);

            android.content.SharedPreferences sp = ctx.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE);
            JSONArray poses = new JSONArray();
            try {
                JSONArray existing = new JSONArray(sp.getString(KEY_VECTORS, "[]"));
                for (int i = 0; i < existing.length(); i++) {
                    JSONArray p = existing.optJSONArray(i);
                    if (p == null || p.length() != vec.length) continue;
                    // Skip near-duplicate pose so vault keeps diverse angles (upright, lying down, tilted, dim)
                    if (dotProduct(vec, p) < 0.97) {
                        poses.put(p);
                    }
                }
            } catch (Throwable ignored) {}
            poses.put(arr);
            while (poses.length() > MAX_SAVED_POSES) {
                JSONArray trimmed = new JSONArray();
                for (int i = 1; i < poses.length(); i++) trimmed.put(poses.optJSONArray(i));
                poses = trimmed;
            }

            sp.edit()
                .putString(KEY_VECTOR, arr.toString())
                .putString(KEY_VECTORS, poses.toString())
                .apply();
            out.put("ok", true);
            out.put("faceDetected", found[0]);
            out.put("poseCount", poses.length());
        } catch (Throwable e) {
            try { out.put("ok", false); out.put("reason", "error"); } catch (Throwable ignored) {}
        }
        return out.toString();
    }

    private static JSONObject compareBitmapToStored(Context ctx, Bitmap bmp, double threshold, boolean requireFaceFound) {
        JSONObject out = new JSONObject();
        try {
            if (ctx == null || !hasOwnerFace(ctx)) {
                out.put("matched", false); out.put("score", 0); out.put("reason", "not_enrolled");
                return out;
            }
            if (bmp == null) {
                out.put("matched", false); out.put("score", 0); out.put("reason", "decode_failed");
                return out;
            }
            boolean[] found = new boolean[1];
            float[] live = extractFaceDescriptor(bmp, found);
            if (requireFaceFound && !found[0]) {
                out.put("matched", false); out.put("score", 0); out.put("faceDetected", false); out.put("reason", "no_face_visible");
                return out;
            }
            if (live == null) {
                out.put("matched", false); out.put("score", 0); out.put("reason", "extract_failed");
                return out;
            }
            android.content.SharedPreferences sp = ctx.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE);
            double bestDot = -1.0;
            boolean anyCompared = false;
            try {
                JSONArray poses = new JSONArray(sp.getString(KEY_VECTORS, "[]"));
                for (int i = 0; i < poses.length(); i++) {
                    double d = dotProduct(live, poses.optJSONArray(i));
                    if (d >= 0.0) {
                        anyCompared = true;
                        if (d > bestDot) bestDot = d;
                    }
                }
            } catch (Throwable ignored) {}
            try {
                JSONArray legacy = new JSONArray(sp.getString(KEY_VECTOR, "[]"));
                double d = dotProduct(live, legacy);
                if (d >= 0.0) {
                    anyCompared = true;
                    if (d > bestDot) bestDot = d;
                }
            } catch (Throwable ignored) {}
            if (!anyCompared) {
                out.put("matched", false); out.put("score", 0); out.put("reason", "dimension_mismatch");
                return out;
            }
            int pct = (int) Math.max(0, Math.min(100, Math.round(bestDot * 100.0)));
            boolean matched = bestDot >= threshold;
            out.put("matched", matched);
            out.put("score", pct);
            out.put("faceDetected", found[0]);
            out.put("reason", matched ? "owner_face_verified" : "face_mismatch");
        } catch (Throwable e) {
            try { out.put("matched", false); out.put("score", 0); out.put("reason", "error"); } catch (Throwable ignored) {}
        }
        return out;
    }

    public static String verifyFaceBase64(Context ctx, String dataUrl) {
        return compareBitmapToStored(ctx, decodeDataUrl(dataUrl), 0.58, false).toString();
    }

    public static void tryAutoFaceUnlockAsync(Context ctx, AutoUnlockCallback cb) {
        if (ctx == null || !hasOwnerFace(ctx) || !isFaceWakeUnlockEnabled(ctx)) return;
        if (ContextCompat.checkSelfPermission(ctx, Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
            if (cb != null) cb.onResult(false, 0, "no_camera_permission");
            return;
        }
        long now = System.currentTimeMillis();
        if ((now - lastAutoScanAttemptMs) < 2200L) return;
        if (!autoScanRunning.compareAndSet(false, true)) return;
        lastAutoScanAttemptMs = now;

        final Context appCtx = ctx.getApplicationContext();
        final Handler mainH = new Handler(Looper.getMainLooper());
        final HandlerThread ht = new HandlerThread("JarvisFaceScan");
        ht.start();
        final Handler bgH = new Handler(ht.getLooper());
        final AtomicBoolean finished = new AtomicBoolean(false);
        final CameraDevice[] camHolder = new CameraDevice[1];
        final CameraCaptureSession[] sessHolder = new CameraCaptureSession[1];
        final ImageReader[] readerHolder = new ImageReader[1];

        final Runnable cleanupAndFinish = () -> {
            try { if (sessHolder[0] != null) sessHolder[0].close(); } catch (Throwable ignored) {}
            try { if (camHolder[0] != null) camHolder[0].close(); } catch (Throwable ignored) {}
            try { if (readerHolder[0] != null) readerHolder[0].close(); } catch (Throwable ignored) {}
            try { ht.quitSafely(); } catch (Throwable ignored) {}
            autoScanRunning.set(false);
        };

        final FaceReport reportOnce = (resObj, fallbackReason) -> {
            if (!finished.compareAndSet(false, true)) return;
            cleanupAndFinish.run();
            boolean matched = resObj != null && resObj.optBoolean("matched", false);
            int score = resObj != null ? resObj.optInt("score", 0) : 0;
            String reason = resObj != null ? resObj.optString("reason", fallbackReason) : fallbackReason;
            if (cb != null) mainH.post(() -> cb.onResult(matched, score, reason));
        };

        // Hard 3.4s watchdog so camera is ALWAYS released cleanly
        mainH.postDelayed(() -> reportOnce.report(null, "timeout"), 3400L);

        bgH.post(() -> {
            try {
                CameraManager cm = (CameraManager) appCtx.getSystemService(Context.CAMERA_SERVICE);
                if (cm == null) {
                    reportOnce.report(null, "no_camera_manager");
                    return;
                }
                String frontId = null;
                int sensorOrient = 270;
                for (String id : cm.getCameraIdList()) {
                    CameraCharacteristics cc = cm.getCameraCharacteristics(id);
                    Integer facing = cc.get(CameraCharacteristics.LENS_FACING);
                    if (facing != null && facing == CameraCharacteristics.LENS_FACING_FRONT) {
                        frontId = id;
                        Integer ori = cc.get(CameraCharacteristics.SENSOR_ORIENTATION);
                        if (ori != null) sensorOrient = ori;
                        break;
                    }
                }
                if (frontId == null) {
                    reportOnce.report(null, "no_front_camera");
                    return;
                }
                final int finalOrient = sensorOrient;
                final int[] framesSeen = new int[]{ 0 };
                final ImageReader reader = ImageReader.newInstance(640, 480, ImageFormat.JPEG, 2);
                readerHolder[0] = reader;
                reader.setOnImageAvailableListener(ir -> {
                    Image img = null;
                    Bitmap scaled = null;
                    try {
                        img = ir.acquireLatestImage();
                        if (img == null || finished.get()) return;
                        framesSeen[0]++;
                        ByteBuffer buf = img.getPlanes()[0].getBuffer();
                        byte[] bytes = new byte[buf.remaining()];
                        buf.get(bytes);
                        BitmapFactory.Options opts = new BitmapFactory.Options();
                        opts.inPreferredConfig = Bitmap.Config.RGB_565;
                        Bitmap raw = BitmapFactory.decodeByteArray(bytes, 0, bytes.length, opts);
                        if (raw == null) {
                            reportOnce.report(null, "decode_failed");
                            return;
                        }
                        // On Samsung Galaxy F15 Camera2, frame #1 can be dark before AE converges; allow 1 retry frame
                        if (framesSeen[0] == 1 && estimateMeanLuminance(raw) < 0.14) {
                            raw.recycle();
                            if (camHolder[0] != null && sessHolder[0] != null && !finished.get()) {
                                try {
                                    CaptureRequest.Builder req2 = camHolder[0].createCaptureRequest(CameraDevice.TEMPLATE_STILL_CAPTURE);
                                    req2.addTarget(reader.getSurface());
                                    req2.set(CaptureRequest.CONTROL_MODE, CaptureRequest.CONTROL_MODE_AUTO);
                                    req2.set(CaptureRequest.CONTROL_AE_MODE, CaptureRequest.CONTROL_AE_MODE_ON);
                                    sessHolder[0].capture(req2.build(), null, bgH);
                                    return;
                                } catch (Throwable ignored) {}
                            }
                        }
                        Matrix mx = new Matrix();
                        mx.postRotate(finalOrient);
                        mx.postScale(-1f, 1f); // Mirror front camera to match enrollment preview
                        Bitmap upright = Bitmap.createBitmap(raw, 0, 0, raw.getWidth(), raw.getHeight(), mx, true);
                        if (upright != raw) raw.recycle();
                        scaled = downscaleBitmap(upright, 320);
                        // Require an actual detected face (eyes locked across upright/tilted/90deg angles) so dark pockets/ceilings never unlock accidentally
                        JSONObject res = compareBitmapToStored(appCtx, scaled, 0.56, true);
                        reportOnce.report(res, "done");
                    } catch (Throwable err) {
                        reportOnce.report(null, "frame_error");
                    } finally {
                        if (scaled != null && !scaled.isRecycled()) {
                            try { scaled.recycle(); } catch (Throwable ignored) {}
                        }
                        if (img != null) {
                            try { img.close(); } catch (Throwable ignored) {}
                        }
                    }
                }, bgH);

                if (ContextCompat.checkSelfPermission(appCtx, Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
                    reportOnce.report(null, "no_camera_permission");
                    return;
                }
                cm.openCamera(frontId, new CameraDevice.StateCallback() {
                    @Override
                    public void onOpened(CameraDevice camera) {
                        if (finished.get()) {
                            try { camera.close(); } catch (Throwable ignored) {}
                            return;
                        }
                        camHolder[0] = camera;
                        try {
                            Surface surf = reader.getSurface();
                            camera.createCaptureSession(Collections.singletonList(surf), new CameraCaptureSession.StateCallback() {
                                @Override
                                public void onConfigured(CameraCaptureSession session) {
                                    if (finished.get()) return;
                                    sessHolder[0] = session;
                                    try {
                                        CaptureRequest.Builder req = camera.createCaptureRequest(CameraDevice.TEMPLATE_STILL_CAPTURE);
                                        req.addTarget(surf);
                                        req.set(CaptureRequest.CONTROL_MODE, CaptureRequest.CONTROL_MODE_AUTO);
                                        req.set(CaptureRequest.CONTROL_AE_MODE, CaptureRequest.CONTROL_AE_MODE_ON);
                                        session.capture(req.build(), null, bgH);
                                    } catch (Throwable e) {
                                        reportOnce.report(null, "capture_failed");
                                    }
                                }

                                @Override
                                public void onConfigureFailed(CameraCaptureSession session) {
                                    reportOnce.report(null, "session_failed");
                                }
                            }, bgH);
                        } catch (Throwable e) {
                            reportOnce.report(null, "session_error");
                        }
                    }

                    @Override
                    public void onDisconnected(CameraDevice camera) {
                        reportOnce.report(null, "disconnected");
                    }

                    @Override
                    public void onError(CameraDevice camera, int error) {
                        reportOnce.report(null, "cam_error_" + error);
                    }
                }, bgH);
            } catch (Throwable e) {
                reportOnce.report(null, "open_failed");
            }
        });
    }
}
`;
fs.writeFileSync(faceAuthPath, faceAuthCode);

// 3b. Generate JarvisKnowledgeEngine.java for direct APK-side general knowledge (curated + Wikipedia/DuckDuckGo)
const knowledgeEnginePath = path.join(javaDir, 'JarvisKnowledgeEngine.java');
const knowledgeEngineCode = `package com.jarvis.assistant;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.Uri;
import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Locale;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONObject;

public class JarvisKnowledgeEngine {
    private static final ExecutorService QUERY_POOL = Executors.newFixedThreadPool(3);
    private static final String BACKEND_PROCESS_URL = "https://ais-pre-p4jos3plr3cl67xao2hvll-109399473900.asia-northeast1.run.app/api/jarvis/process";
    private static final String BACKEND_BASE_DEFAULT = "https://ais-pre-p4jos3plr3cl67xao2hvll-109399473900.asia-northeast1.run.app";
    private static final ArrayList<JSONObject> BG_CONV_HISTORY = new ArrayList<>();
    private static volatile long backendDeadUntilMs = 0L;

    public static boolean isBackendLikelyUp() {
        return System.currentTimeMillis() >= backendDeadUntilMs;
    }

    public static void markBackendDownBriefly() {
        backendDeadUntilMs = System.currentTimeMillis() + 20000L;
    }

    public static void markBackendUp() {
        backendDeadUntilMs = 0L;
    }

    public static String getBackendTtsUrl(Context ctx) {
        String base = BACKEND_BASE_DEFAULT;
        if (ctx != null) {
            try {
                String customUrl = ctx.getSharedPreferences("jarvis_prefs", Context.MODE_PRIVATE).getString("customServerUrl", "").trim();
                if (!customUrl.isEmpty()) {
                    if (!customUrl.startsWith("http://") && !customUrl.startsWith("https://")) {
                        customUrl = "https://" + customUrl;
                    }
                    customUrl = customUrl.replaceAll("/+$", "");
                    if (customUrl.endsWith("/api/jarvis/process")) {
                        customUrl = customUrl.substring(0, customUrl.length() - "/api/jarvis/process".length());
                    }
                    base = customUrl;
                }
            } catch (Exception ignored) {
            }
        }
        return base + "/api/jarvis/tts";
    }

    public static String answerQuestion(String question, String langCode) {
        return answerQuestion(null, question, langCode);
    }

    public static String answerQuestion(Context ctx, String question, String langCode) {
        return answerQuestion(ctx, question, langCode, "");
    }

    public static String answerQuestion(Context ctx, String question, String langCode, String screenContext) {
        if (question == null || question.trim().isEmpty()) return "";
        final String cleanQ = cleanQuestion(question);
        final String detectedLang = detectLangFromText(cleanQ, langCode);
        final boolean isHindi = "hi".equals(detectedLang);
        if (JarvisCommandHelper.isUnsafeSecurityOrPiracyRequest(question)) {
            return isHindi
                ? "सर, मैं मॉडेड, क्रैक्ड या हैक्ड APK ढूंढने या किसी और का फोन हैक करने में मदद नहीं कर सकता। सुरक्षित काम के लिए Play Store से ऑफिशियल ऐप्स यूज़ करें।"
                : "Sorry sir, I cannot help find cracked, hacked, or modded APKs, or assist with unauthorized access to another phone. I can help you install official apps from the Play Store instead.";
        }
        final boolean hasScreen = screenContext != null && !screenContext.trim().isEmpty();
        final String qLow = cleanQ.toLowerCase(Locale.ROOT);
        final boolean asksScreenContent = qLow.matches(".*\\\\b(?:translate|translation|this\\\\s+page|is\\\\s+page|on\\\\s+(?:the\\\\s+|my\\\\s+)?screen|what\\\\s+is\\\\s+on|search\\\\s+this|ye\\\\s+kya|yeh\\\\s+kya|kitne\\\\s+ki|kitne\\\\s+ka)\\\\b.*")
            || question.contains("स्क्रीन") || question.contains("पेज") || question.contains("ट्रांसलेट") || question.contains("ट्रांसलेशन") || question.contains("अनुवाद");

        if (!asksScreenContent) {
            String personal = tryPersonalAnswer(ctx, question, cleanQ, isHindi);
            if (!personal.isEmpty()) return personal;
        }

        if (!hasScreen) {
            String mathAnswer = tryMathCalculation(cleanQ, isHindi);
            if (!mathAnswer.isEmpty()) return mathAnswer;

            String curated = tryCuratedAnswer(cleanQ, isHindi);
            if (!curated.isEmpty()) return curated;
        }

        if (ctx != null && !JarvisCommandHelper.isNetworkAvailable(ctx)) {
            if (hasScreen) {
                return "";
            }
            return isHindi
                ? "सर, अभी इंटरनेट और वाई-फाई बंद है। गूगल या ऑनलाइन जानकारी के लिए कृपया नेट चालू करें। ऐप्स, कॉल, अलार्म, रूटीन, व्हाट्सएप और अनलॉक ऑफलाइन चालू हैं।"
                : "Sir, mobile data and Wi-Fi are currently off. Please turn on internet for Google details; apps, calls, alarms, routines, WhatsApp queuing, and unlock work offline.";
        }

        // Only call Gemini backend when not already tried/down so answers stay blazing fast
        if (isBackendLikelyUp()) {
            String geminiReply = queryGeminiBackend(ctx, question, screenContext, langCode);
            if (geminiReply != null && !geminiReply.trim().isEmpty()) {
                return geminiReply.trim();
            }
        }

        return queryFastWebFallback(cleanQ, detectedLang, hasScreen);
    }

    private static String queryFastWebFallback(String cleanQ, String detectedLang, boolean hasScreen) {
        if (isPersonalOrIncompleteQuery(cleanQ) && !hasScreen) {
            return "Sir, I didn't quite catch that — could you say it once more?";
        }

        try {
            Future<String> ddgFuture = QUERY_POOL.submit((Callable<String>) () -> {
                try {
                    String ddg = queryDuckDuckGo(cleanQ);
                    return ddg != null ? trimToTwoSentences(ddg) : "";
                } catch (Exception ignored) {
                    return "";
                }
            });
            Future<String> wikiFuture = QUERY_POOL.submit((Callable<String>) () -> {
                try {
                    String wiki = queryWikipedia(cleanQ, "en");
                    if (wiki.isEmpty() && !"en".equals(detectedLang)) {
                        wiki = queryWikipedia(cleanQ, detectedLang);
                    }
                    return wiki != null ? wiki : "";
                } catch (Exception ignored) {
                    return "";
                }
            });

            String ddg = "";
            try {
                ddg = ddgFuture.get(1150L, TimeUnit.MILLISECONDS);
            } catch (Exception ignored) {
            }
            if (ddg != null && !ddg.isEmpty()) {
                wikiFuture.cancel(true);
                return ddg;
            }

            String wiki = "";
            try {
                wiki = wikiFuture.get(1450L, TimeUnit.MILLISECONDS);
            } catch (Exception ignored) {
            }
            ddgFuture.cancel(true);
            if (wiki != null && !wiki.isEmpty()) return wiki;
        } catch (Exception ignored) {
        }

        return "";
    }

    public static JSONObject resolveStructuredResponse(Context ctx, String question, String langCode, String screenContext) {
        JSONObject out = new JSONObject();
        try {
            if (question == null || question.trim().isEmpty()) return out;
            final String cleanQ = cleanQuestion(question);
            final String detectedLang = detectLangFromText(cleanQ, langCode);
            final boolean isHindi = "hi".equals(detectedLang);
            if (JarvisCommandHelper.isUnsafeSecurityOrPiracyRequest(question)) {
                out.put("intent", "GENERAL_CONVERSATION");
                out.put("reply", isHindi
                    ? "सर, मैं मॉडेड, क्रैक्ड या हैक्ड APK ढूंढने या किसी और का फोन हैक करने में मदद नहीं कर सकता। सुरक्षित काम के लिए Play Store से ऑफिशियल ऐप्स यूज़ करें।"
                    : "Sorry sir, I cannot help find cracked, hacked, or modded APKs, or assist with unauthorized access to another phone. I can help you install official apps from the Play Store instead.");
                return out;
            }
            final boolean hasScreen = screenContext != null && !screenContext.trim().isEmpty();
            final String qLow = cleanQ.toLowerCase(Locale.ROOT);
            final boolean asksScreenContent = qLow.matches(".*\\\\b(?:translate|translation|this\\\\s+page|is\\\\s+page|on\\\\s+(?:the\\\\s+|my\\\\s+)?screen|what\\\\s+is\\\\s+on|search\\\\s+this|ye\\\\s+kya|yeh\\\\s+kya|kitne\\\\s+ki|kitne\\\\s+ka)\\\\b.*")
                || question.contains("स्क्रीन") || question.contains("पेज") || question.contains("ट्रांसलेट") || question.contains("ट्रांसलेशन") || question.contains("अनुवाद");

            if (!asksScreenContent) {
                String personal = tryPersonalAnswer(ctx, question, cleanQ, isHindi);
                if (!personal.isEmpty()) {
                    out.put("intent", "GENERAL_CONVERSATION");
                    out.put("reply", personal);
                    return out;
                }
            }
            if (!hasScreen) {
                String mathAnswer = tryMathCalculation(cleanQ, isHindi);
                if (!mathAnswer.isEmpty()) {
                    out.put("intent", "GENERAL_CONVERSATION");
                    out.put("reply", mathAnswer);
                    return out;
                }
                String curated = tryCuratedAnswer(cleanQ, isHindi);
                if (!curated.isEmpty()) {
                    out.put("intent", "GENERAL_CONVERSATION");
                    out.put("reply", curated);
                    return out;
                }
            }
            if (ctx != null && !JarvisCommandHelper.isNetworkAvailable(ctx)) {
                if (!hasScreen) {
                    out.put("intent", "GENERAL_CONVERSATION");
                    out.put("reply", isHindi
                        ? "सर, अभी इंटरनेट और वाई-फाई बंद है। गूगल या ऑनलाइन जानकारी के लिए कृपया नेट चालू करें। ऐप्स, कॉल, अलार्म, रूटीन, व्हाट्सएप और अनलॉक ऑफलाइन चालू हैं।"
                        : "Sir, mobile data and Wi-Fi are currently off. Please turn on internet for Google details; apps, calls, alarms, routines, WhatsApp queuing, and unlock work offline.");
                }
                return out;
            }

            JSONObject geminiJson = isBackendLikelyUp() ? queryGeminiStructured(ctx, question, screenContext, langCode) : null;
            if (geminiJson != null) {
                String reply = geminiJson.optString("hindiVoiceReply", "").trim();
                if (reply.isEmpty()) reply = geminiJson.optString("englishActionSummary", "").trim();
                if (!reply.isEmpty()) {
                    out.put("intent", geminiJson.optString("intent", "GENERAL_CONVERSATION"));
                    out.put("reply", reply);
                    JSONObject ap = geminiJson.optJSONObject("actionPayload");
                    if (ap != null) out.put("actionPayload", ap);
                    return out;
                }
            }

            // Skip calling Gemini a second time — go straight to fast DuckDuckGo/Wikipedia fallback!
            String fallback = queryFastWebFallback(cleanQ, detectedLang, hasScreen);
            if (fallback != null && !fallback.trim().isEmpty()) {
                out.put("intent", "GENERAL_CONVERSATION");
                out.put("reply", fallback.trim());
            }
        } catch (Exception ignored) {
        }
        return out;
    }

    public static JSONObject queryGeminiStructured(Context ctx, String commandText, String screenContext, String langCode) {
        java.util.List<String> candidateUrls = new java.util.ArrayList<>();
        if (ctx != null) {
            try {
                SharedPreferences prefsUrl = ctx.getSharedPreferences("jarvis_prefs", Context.MODE_PRIVATE);
                String customUrl = prefsUrl.getString("customServerUrl", "").trim();
                if (!customUrl.isEmpty()) {
                    if (!customUrl.startsWith("http://") && !customUrl.startsWith("https://")) {
                        customUrl = "https://" + customUrl;
                    }
                    customUrl = customUrl.replaceAll("/+$", "");
                    if (!customUrl.endsWith("/api/jarvis/process")) {
                        customUrl = customUrl + "/api/jarvis/process";
                    }
                    candidateUrls.add(customUrl);
                }
            } catch (Exception ignored) {
            }
        }
        if (!candidateUrls.contains(BACKEND_PROCESS_URL)) {
            candidateUrls.add(BACKEND_PROCESS_URL);
        }

        for (String targetUrl : candidateUrls) {
            HttpURLConnection conn = null;
            try {
                URL url = new URL(targetUrl);
                conn = (HttpURLConnection) url.openConnection();
                conn.setRequestMethod("POST");
                conn.setConnectTimeout(2200);
                conn.setReadTimeout(4500);
                conn.setDoOutput(true);
                conn.setRequestProperty("Content-Type", "application/json; charset=UTF-8");
                conn.setRequestProperty("Accept", "application/json");

                JSONObject payload = new JSONObject();
                payload.put("command", commandText);
                // Default replies to warm natural English unless user explicitly switched langCode or asked for Hindi/Marathi reply
                String qLowerLang = commandText == null ? "" : commandText.toLowerCase(Locale.ROOT);
                boolean explicitHindiAsk = qLowerLang.matches(".*\\\\b(?:in\\\\s+hindi|hindi\\\\s+mein|hindi\\\\s+me|hindi\\\\s+jawab)\\\\b.*")
                    || (commandText != null && (commandText.contains("हिंदी में") || commandText.contains("हिन्दी में")));
                boolean explicitMarathiAsk = qLowerLang.matches(".*\\\\b(?:in\\\\s+marathi|marathi\\\\s+mein|marathi\\\\s+me)\\\\b.*")
                    || (commandText != null && commandText.contains("मराठीत"));
                boolean isMr = explicitMarathiAsk || (langCode != null && langCode.toLowerCase(Locale.ROOT).startsWith("mr"));
                boolean isHi = !isMr && (explicitHindiAsk || (langCode != null && langCode.toLowerCase(Locale.ROOT).startsWith("hi")));
                payload.put("activeLanguage", isMr ? "Marathi" : isHi ? "Hindi" : "English");
                payload.put("activeLanguageCode", isMr ? "mr-IN" : isHi ? "hi-IN" : "en-IN");
                payload.put("personalityMode", "friend");
                if (screenContext != null && !screenContext.trim().isEmpty()) {
                    payload.put("screenContextText", screenContext.trim());
                }
                synchronized (BG_CONV_HISTORY) {
                    if (!BG_CONV_HISTORY.isEmpty()) {
                        payload.put("conversationHistory", new JSONArray(BG_CONV_HISTORY));
                    }
                }

                JSONObject devCtx = new JSONObject();
                devCtx.put("localDate", new java.text.SimpleDateFormat("EEEE, MMMM d, yyyy", Locale.US).format(new java.util.Date()));
                devCtx.put("localTime", new java.text.SimpleDateFormat("hh:mm a", Locale.US).format(new java.util.Date()));
                if (ctx != null) {
                    SharedPreferences prefs = ctx.getSharedPreferences("jarvis_prefs", Context.MODE_PRIVATE);
                    String uName = prefs.getString("userName", "").trim();
                    if (!uName.isEmpty()) devCtx.put("userName", uName);
                    String profRaw = prefs.getString("ownerProfileJson", "").trim();
                    if (!profRaw.isEmpty()) {
                        try {
                            payload.put("ownerProfile", new JSONObject(profRaw));
                        } catch (Exception ignored) {
                        }
                    }
                }
                payload.put("deviceContext", devCtx);
                if (ctx != null) {
                    String bSummary = JarvisCommandHelper.getBehaviorContextSummary(ctx);
                    if (bSummary != null && !bSummary.isEmpty()) {
                        payload.put("behaviorSummary", bSummary);
                    }
                }

                byte[] outBytes = payload.toString().getBytes(StandardCharsets.UTF_8);
                try (OutputStream os = conn.getOutputStream()) {
                    os.write(outBytes);
                    os.flush();
                }

                int status = conn.getResponseCode();
                if (status >= 200 && status < 300) {
                    markBackendUp();
                    InputStream is = conn.getInputStream();
                    BufferedReader reader = new BufferedReader(new InputStreamReader(is, StandardCharsets.UTF_8));
                    StringBuilder sb = new StringBuilder();
                    String line;
                    while ((line = reader.readLine()) != null) {
                        sb.append(line);
                    }
                    JSONObject json = new JSONObject(sb.toString());
                    String reply = json.optString("hindiVoiceReply", "").trim();
                    String eng = json.optString("englishActionSummary", "").trim();
                    if (reply.isEmpty()) reply = eng;
                    String replyLow = reply.toLowerCase(Locale.ROOT);
                    if (!reply.isEmpty()
                        && !replyLow.contains("quota limit")
                        && !replyLow.contains("offline local mode")
                        && !replyLow.contains("local mode is active")
                        && !reply.contains("ऑफलाइन लोकल मोड")
                        && !reply.contains("फ्री एआई कोटा")) {
                        synchronized (BG_CONV_HISTORY) {
                            JSONObject turn = new JSONObject();
                            turn.put("user", commandText);
                            turn.put("assistantEnglish", eng.isEmpty() ? reply : eng);
                            turn.put("assistantHindi", reply);
                            BG_CONV_HISTORY.add(turn);
                            while (BG_CONV_HISTORY.size() > 5) {
                                BG_CONV_HISTORY.remove(0);
                            }
                        }
                        return json;
                    }
                } else if (status == 404 || status >= 500) {
                    markBackendDownBriefly();
                }
            } catch (Exception ignored) {
                markBackendDownBriefly();
            } finally {
                if (conn != null) conn.disconnect();
            }
        }
        return null;
    }

    public static String queryGeminiBackend(Context ctx, String commandText, String screenContext, String langCode) {
        JSONObject json = queryGeminiStructured(ctx, commandText, screenContext, langCode);
        if (json != null) {
            String reply = json.optString("hindiVoiceReply", "").trim();
            if (reply.isEmpty()) reply = json.optString("englishActionSummary", "").trim();
            return reply;
        }
        return "";
    }

    private static String tryPersonalAnswer(Context ctx, String rawQ, String cleanQ, boolean isHindi) {
        String combined = ((rawQ != null ? rawQ : "") + " " + (cleanQ != null ? cleanQ : "")).toLowerCase(Locale.ROOT).trim();
        String savedName = "Hashmi Syed Adnan Mohammed";
        String familyName = "Hashmi Family (हाश्मी खानदान)";
        String familyMembers = "Father: Hashmi Syed Mohammed Yakub | Brothers: Ayaan Hashmi, Firoz Hashmi | Sisters: Mehak Hashmi, Masira Hashmi | Order (Eldest to Youngest): 1. Mehak Hashmi, 2. Hashmi Syed Adnan Mohammed, 3. Ayaan Hashmi, 4. Firoz Hashmi, 5. Masira Hashmi";
        String preferences = "Age: 16 years | Date of Birth: 5 January 2010 (5 जनवरी 2010)";
        String notes = "";
        if (ctx != null) {
            String profileJson = JarvisCommandHelper.getOwnerProfileJson(ctx);
            if (!profileJson.isEmpty()) {
                try {
                    JSONObject obj = new JSONObject(profileJson);
                    String n = obj.optString("fullName", "").trim();
                    String fn = obj.optString("familyName", "").trim();
                    String fm = obj.optString("familyMembers", "").trim();
                    String pr = obj.optString("preferences", "").trim();
                    String nt = obj.optString("notes", "").trim();
                    if (!n.isEmpty()) savedName = n;
                    if (!fn.isEmpty()) familyName = fn;
                    if (!fm.isEmpty()) familyMembers = fm;
                    if (!pr.isEmpty()) preferences = pr;
                    if (!nt.isEmpty()) notes = nt;
                } catch (Exception ignored) {
                }
            }
        }

        if (combined.matches(".*\\\\b(?:my\\\\s+father|father(?:'s)?\\\\s+name|papa\\\\s+ka\\\\s+naam|dad\\\\s+name|who\\\\s+is\\\\s+my\\\\s+(?:father|dad|papa)|abba)\\\\b.*")
            || (rawQ != null && (rawQ.contains("पापा का नाम") || rawQ.contains("फादर") || rawQ.contains("पिता")))) {
            return isHindi
                ? "जी सर, आपके पापा का नाम हाश्मी सैयद मोहम्मद याकूब है।"
                : "Your father is Hashmi Syed Mohammed Yakub, Sir.";
        }
        if (combined.matches(".*\\\\b(?:my\\\\s+brothers?|brothers?\\\\s+names?|bhai\\\\s+ka\\\\s+naam|mere\\\\s+bhai)\\\\b.*")
            || (rawQ != null && (rawQ.contains("भाई का नाम") || rawQ.contains("मेरे भाई") || rawQ.contains("कितने भाई")))) {
            return isHindi
                ? "जी सर, आपके दो भाई हैं: अयान हाश्मी और फ़िरोज़ हाश्मी।"
                : "You have two brothers, Sir: Ayaan Hashmi and Firoz Hashmi.";
        }
        if (combined.matches(".*\\\\b(?:my\\\\s+sisters?|sisters?\\\\s+names?|behen\\\\s+ka\\\\s+naam|behan|meri\\\\s+behen)\\\\b.*")
            || (rawQ != null && (rawQ.contains("बहन का नाम") || rawQ.contains("बहना") || rawQ.contains("मेरी बहन") || rawQ.contains("कितनी बहन")))) {
            return isHindi
                ? "जी सर, आपकी दो बहनें हैं: महक हाश्मी (सबसे बड़ी) और मसीरा हाश्मी (सबसे छोटी)।"
                : "You have two sisters, Sir: Mehak Hashmi (eldest) and Masira Hashmi (youngest).";
        }
        if (combined.matches(".*\\\\b(?:my\\\\s+age|how\\\\s+old|kitne\\\\s+saal|meri\\\\s+umr|date\\\\s+of\\\\s+birth|birth\\\\s*date|dob|birthday|kab\\\\s+paida)\\\\b.*")
            || (rawQ != null && (rawQ.contains("उम्र") || rawQ.contains("कितने साल") || rawQ.contains("जन्म") || rawQ.contains("बर्थडे")))) {
            return isHindi
                ? "जी सर, आपकी उम्र 16 साल है और आपकी जन्मतिथि 5 जनवरी 2010 है।"
                : "You are 16 years old, Sir—born on 5 January 2010.";
        }
        if (combined.matches(".*\\\\b(?:eldest|youngest|family\\\\s+order|sabse\\\\s+bada|sabse\\\\s+badi|sabse\\\\s+chhota|sabse\\\\s+chhoti)\\\\b.*")
            || (rawQ != null && (rawQ.contains("सबसे बड़ी") || rawQ.contains("सबसे बड़ा") || rawQ.contains("सबसे छोटी")))) {
            return isHindi
                ? "जी सर, बड़े से छोटे का क्रम है: 1. महक हाश्मी (सबसे बड़ी), 2. आप अदनान हाश्मी, 3. अयान हाश्मी, 4. फ़िरोज़ हाश्मी, और 5. मसीरा हाश्मी (सबसे छोटी)।"
                : "From eldest to youngest: 1. Mehak Hashmi, 2. You (Adnan Hashmi), 3. Ayaan Hashmi, 4. Firoz Hashmi, and 5. Masira Hashmi.";
        }

        boolean asksDossier = combined.matches(".*\\\\b(?:tell\\\\s+me\\\\s+about\\\\s+me|everything\\\\s+about\\\\s+me|what\\\\s+do\\\\s+you\\\\s+know\\\\s+about\\\\s+me|my\\\\s+(?:full\\\\s+)?(?:info|information|details|profile|dossier)|mere\\\\s+baare|meri\\\\s+jankari|sab\\\\s+batao\\\\s+mere\\\\s+baare)\\\\b.*")
            || (rawQ != null && (rawQ.contains("मेरे बारे में") || rawQ.contains("मेरी जानकारी") || rawQ.contains("मेरा पूरा")));
        if (asksDossier) {
            StringBuilder sb = new StringBuilder();
            if (!savedName.isEmpty()) {
                sb.append(isHindi ? "आपका पूरा नाम " + savedName + " है। " : "Your name is " + savedName + ". ");
            }
            if (!preferences.isEmpty()) {
                sb.append(isHindi ? "उम्र व जन्मतिथि: " + preferences + "। " : "Details: " + preferences + ". ");
            }
            if (!familyName.isEmpty()) {
                sb.append(isHindi ? "खानदान: " + familyName + "। " : "Family: " + familyName + ". ");
            }
            if (!familyMembers.isEmpty()) {
                sb.append(isHindi ? "परिवार के सदस्य: " + familyMembers + "। " : "Family members: " + familyMembers + ". ");
            }
            if (!notes.isEmpty()) {
                sb.append(isHindi ? "खास नोट्स: " + notes + "।" : "Notes: " + notes + ".");
            }
            return sb.toString().trim();
        }

        boolean asksFamily = combined.matches(".*\\\\b(?:family\\\\s+name|khandaan|khandan|khanadan|parivar|parivaar|surname|dynasty|lineage|gotra|who\\\\s+is\\\\s+in\\\\s+my\\\\s+family|my\\\\s+family|mere\\\\s+(?:khandaan|khandan|parivar))\\\\b.*")
            || (rawQ != null && (rawQ.contains("खानदान") || rawQ.contains("परिवार")));
        if (asksFamily) {
            return isHindi
                ? "जी सर, आपका खानदान " + familyName + " है। " + familyMembers
                : "Sir, your family is " + familyName + ". " + familyMembers;
        }

        if (combined.matches(".*\\\\b(?:what(?:'s| is)\\\\s+my\\\\s+name|who\\\\s+am\\\\s+i|tell\\\\s+me\\\\s+my\\\\s+name|my\\\\s+name|mera\\\\s+(?:naam|name)\\\\s+kya|main\\\\s+kaun\\\\s+hu)\\\\b.*")
            || (rawQ != null && (rawQ.contains("मेरा नाम क्या") || rawQ.contains("मेरा नेम क्या") || rawQ.contains("मेरे नाम क्या") || rawQ.contains("मैं कौन हूँ")))) {
            return isHindi
                ? "जी सर, आपका पूरा नाम " + savedName + " है (" + familyName + ")।"
                : "Your name is " + savedName + ", from the " + familyName + ", Sir.";
        }
        if (combined.matches(".*\\\\b(?:what(?:'s| is)\\\\s+your\\\\s+name|who\\\\s+are\\\\s+you|tumhara\\\\s+naam\\\\s+kya|aapka\\\\s+naam\\\\s+kya)\\\\b.*")
            || (rawQ != null && (rawQ.contains("तुम्हारा नाम क्या") || rawQ.contains("आपका नाम क्या") || rawQ.contains("आप कौन")))) {
            return isHindi
                ? "मेरा नाम जार्विस है, आपका पर्सनल एआई असिस्टेंट।"
                : "I am J.A.R.V.I.S., your personal AI assistant.";
        }
        return "";
    }

    private static String tryMathCalculation(String rawQ, boolean isHindi) {
        if (rawQ == null || rawQ.trim().isEmpty()) return "";
        try {
            String lower = rawQ.toLowerCase(Locale.ROOT).trim();
            if (!lower.matches(".*\\\\d.*")) return "";

            // Standalone Percentage: "15% of 2400" or "2400 ka 15%"
            Matcher pctOf = Pattern.compile("^(?:what\\\\s+is\\\\s+)?(\\\\d+(?:\\\\.\\\\d+)?)\\\\s*(?:%|percent|percentage)\\\\s+(?:of|ka|ke|की|का)\\\\s+(\\\\d+(?:\\\\.\\\\d+)?)\\\\s*\\\\??$").matcher(lower);
            if (pctOf.find()) {
                double p = Double.parseDouble(pctOf.group(1));
                double base = Double.parseDouble(pctOf.group(2));
                String formatted = formatMathResult((p / 100.0) * base);
                return isHindi ? "इसका उत्तर " + formatted + " है, सर।" : "The answer is " + formatted + ", sir.";
            }
            Matcher pctRev = Pattern.compile("^(\\\\d+(?:\\\\.\\\\d+)?)\\\\s+(?:ka|ke|of|की|का)\\\\s+(\\\\d+(?:\\\\.\\\\d+)?)\\\\s*(?:%|percent|percentage|प्रतिशत)(?:\\\\s+kitna.*)?\\\\??$").matcher(lower);
            if (pctRev.find()) {
                double base = Double.parseDouble(pctRev.group(1));
                double p = Double.parseDouble(pctRev.group(2));
                String formatted = formatMathResult((p / 100.0) * base);
                return isHindi ? "इसका उत्तर " + formatted + " है, सर।" : "The answer is " + formatted + ", sir.";
            }

            // Square root & cube root
            Matcher sqrtMatch = Pattern.compile("(?:square\\\\s*root\\\\s*(?:of)?|sqrt)\\\\s+(\\\\d+(?:\\\\.\\\\d+)?)").matcher(lower);
            if (sqrtMatch.find()) {
                double v = Math.sqrt(Double.parseDouble(sqrtMatch.group(1)));
                String formatted = formatMathResult(v);
                return isHindi ? "वर्गमूल " + formatted + " है, सर।" : "The square root is " + formatted + ", sir.";
            }
            Matcher cbrtMatch = Pattern.compile("(?:cube\\\\s*root\\\\s*(?:of)?|cbrt)\\\\s+(\\\\d+(?:\\\\.\\\\d+)?)").matcher(lower);
            if (cbrtMatch.find()) {
                double v = Math.cbrt(Double.parseDouble(cbrtMatch.group(1)));
                String formatted = formatMathResult(v);
                return isHindi ? "घनमूल " + formatted + " है, सर।" : "The cube root is " + formatted + ", sir.";
            }
            Matcher sqMatch = Pattern.compile("(?:square\\\\s+of)\\\\s+(\\\\d+(?:\\\\.\\\\d+)?)").matcher(lower);
            if (sqMatch.find()) {
                double num = Double.parseDouble(sqMatch.group(1));
                String formatted = formatMathResult(num * num);
                return isHindi ? "इसका वर्ग " + formatted + " है, सर।" : "The square is " + formatted + ", sir.";
            }
            Matcher cubeMatch = Pattern.compile("(?:cube\\\\s+of)\\\\s+(\\\\d+(?:\\\\.\\\\d+)?)").matcher(lower);
            if (cubeMatch.find()) {
                double num = Double.parseDouble(cubeMatch.group(1));
                String formatted = formatMathResult(num * num * num);
                return isHindi ? "इसका घन " + formatted + " है, सर।" : "The cube is " + formatted + ", sir.";
            }

            // Discount / GST markup: "1500 minus 15%" or "1500 plus 18%"
            Matcher discMatch = Pattern.compile("^(\\\\d+(?:\\\\.\\\\d+)?)\\\\s*(?:minus|-|discount|off|less)\\\\s*(\\\\d+(?:\\\\.\\\\d+)?)\\\\s*(?:%|percent|प्रतिशत)\\\\s*(?:discount|off)?$").matcher(lower);
            if (discMatch.find()) {
                double base = Double.parseDouble(discMatch.group(1));
                double pct = Double.parseDouble(discMatch.group(2));
                String resStr = formatMathResult(base - (base * pct / 100.0));
                String saveStr = formatMathResult(base * pct / 100.0);
                return isHindi ? (pct + "% छूट के बाद " + resStr + " होगा (बचत " + saveStr + "), सर।") : ("After " + formatMathResult(pct) + "% off, that is " + resStr + " (saving " + saveStr + "), sir.");
            }
            Matcher addPctMatch = Pattern.compile("^(\\\\d+(?:\\\\.\\\\d+)?)\\\\s*(?:plus|\\\\+|add)\\\\s*(\\\\d+(?:\\\\.\\\\d+)?)\\\\s*(?:%|percent|प्रतिशत)(?:\\\\s*gst)?$").matcher(lower);
            if (addPctMatch.find()) {
                double base = Double.parseDouble(addPctMatch.group(1));
                double pct = Double.parseDouble(addPctMatch.group(2));
                String resStr = formatMathResult(base + (base * pct / 100.0));
                return isHindi ? (pct + "% जोड़ने के बाद " + resStr + " होगा, सर।") : ("Adding " + formatMathResult(pct) + "% gives " + resStr + ", sir.");
            }

            // Ratio percentage: "450 out of 600 percent"
            Matcher ratioPct = Pattern.compile("(\\\\d+(?:\\\\.\\\\d+)?)\\\\s+(?:out\\\\s+of|me\\\\s+se|में\\\\s+से)\\\\s+(\\\\d+(?:\\\\.\\\\d+)?)\\\\s*(?:%|percent|percentage|प्रतिशत)?").matcher(lower);
            if (ratioPct.find() && (lower.contains("%") || lower.contains("percent") || lower.contains("प्रतिशत"))) {
                double part = Double.parseDouble(ratioPct.group(1));
                double whole = Double.parseDouble(ratioPct.group(2));
                if (whole != 0) {
                    String formatted = formatMathResult((part / whole) * 100.0);
                    return isHindi ? ("यह " + formatted + " प्रतिशत है, सर।") : ("That is " + formatted + " percent, sir.");
                }
            }

            // Fast zero-lag unit conversions (km/miles, kg/lbs, C/F, GB/MB, ft/m, inch/cm, USD/INR approx)
            Matcher convMatch = Pattern.compile("(?:convert\\\\s+)?(-?\\\\d+(?:\\\\.\\\\d+)?)\\\\s*(km|kilometers?|किलोमीटर|miles?|माइल|kg|kilos?|kilograms?|किलो|lbs?|pounds?|°?c|celsius|°?f|fahrenheit|gb|mb|ft|feet|meters?|inch|inches|cm|minutes?|mins?|hours?|hrs?|usd|dollars?|inr|rupees?)\\\\s+(?:to|in|into|में)\\\\s*(km|kilometers?|किलोमीटर|miles?|माइल|kg|kilos?|kilograms?|किलो|lbs?|pounds?|°?c|celsius|°?f|fahrenheit|gb|mb|ft|feet|meters?|inch|inches|cm|minutes?|mins?|hours?|hrs?|usd|dollars?|inr|rupees?)").matcher(lower);
            if (convMatch.find()) {
                double val = Double.parseDouble(convMatch.group(1));
                String u1 = convMatch.group(2);
                String u2 = convMatch.group(3);
                double converted = Double.NaN;
                String outUnit = u2;
                boolean isKm1 = u1.startsWith("km") || u1.startsWith("kilo") && u1.contains("meter") || u1.equals("किलोमीटर");
                boolean isMi1 = u1.startsWith("mile") || u1.equals("माइल");
                boolean isKm2 = u2.startsWith("km") || u2.startsWith("kilo") && u2.contains("meter") || u2.equals("किलोमीटर");
                boolean isMi2 = u2.startsWith("mile") || u2.equals("माइल");
                if (isKm1 && isMi2) { converted = val * 0.621371; outUnit = "miles"; }
                else if (isMi1 && isKm2) { converted = val * 1.60934; outUnit = "km"; }
                else if ((u1.startsWith("kg") || u1.equals("kilo") || u1.equals("kilos") || u1.equals("kilogram") || u1.equals("kilograms") || u1.equals("किलो")) && (u2.startsWith("lb") || u2.startsWith("pound"))) { converted = val * 2.20462; outUnit = "lbs"; }
                else if ((u1.startsWith("lb") || u1.startsWith("pound")) && (u2.startsWith("kg") || u2.startsWith("kilo") || u2.equals("किलो"))) { converted = val / 2.20462; outUnit = "kg"; }
                else if ((u1.equals("c") || u1.equals("°c") || u1.equals("celsius")) && (u2.equals("f") || u2.equals("°f") || u2.equals("fahrenheit"))) { converted = (val * 9.0 / 5.0) + 32.0; outUnit = "°F"; }
                else if ((u1.equals("f") || u1.equals("°f") || u1.equals("fahrenheit")) && (u2.equals("c") || u2.equals("°c") || u2.equals("celsius"))) { converted = (val - 32.0) * 5.0 / 9.0; outUnit = "°C"; }
                else if (u1.equals("gb") && u2.equals("mb")) { converted = val * 1024.0; outUnit = "MB"; }
                else if (u1.equals("mb") && u2.equals("gb")) { converted = val / 1024.0; outUnit = "GB"; }
                else if ((u1.equals("ft") || u1.equals("feet")) && u2.startsWith("meter")) { converted = val * 0.3048; outUnit = "meters"; }
                else if (u1.startsWith("meter") && (u2.equals("ft") || u2.equals("feet"))) { converted = val / 0.3048; outUnit = "feet"; }
                else if (u1.startsWith("inch") && u2.equals("cm")) { converted = val * 2.54; outUnit = "cm"; }
                else if (u1.equals("cm") && u2.startsWith("inch")) { converted = val / 2.54; outUnit = "inches"; }
                else if (u1.startsWith("min") && (u2.startsWith("hour") || u2.startsWith("hr"))) { converted = val / 60.0; outUnit = "hours"; }
                else if ((u1.startsWith("hour") || u1.startsWith("hr")) && u2.startsWith("min")) { converted = val * 60.0; outUnit = "minutes"; }
                else if ((u1.equals("usd") || u1.startsWith("dollar")) && (u2.equals("inr") || u2.startsWith("rupee"))) { converted = val * 84.0; outUnit = "INR (approx)"; }
                else if ((u1.equals("inr") || u1.startsWith("rupee")) && (u2.equals("usd") || u2.startsWith("dollar"))) { converted = val / 84.0; outUnit = "USD (approx)"; }
                if (!Double.isNaN(converted)) {
                    String formatted = formatMathResult(converted);
                    return isHindi ? (formatted + " " + outUnit + " होता है, सर।") : ("That equals " + formatted + " " + outUnit + ", sir.");
                }
            }

            String expr = lower
                .replaceAll("^(?:what\\\\s+is|calculate|compute|solve|evaluate|kitna\\\\s+hota\\\\s+hai|kitna\\\\s+hai|hisaab\\\\s+karo)\\\\s+", "")
                .replaceAll("\\\\bmultiplied\\\\s+by\\\\b", "*")
                .replaceAll("\\\\bdivided\\\\s+by\\\\b", "/")
                .replaceAll("\\\\b(?:plus|add|jodo)\\\\b", "+")
                .replaceAll("\\\\b(?:minus|subtract|ghatao)\\\\b", "-")
                .replaceAll("\\\\b(?:times|into|guna)\\\\b", "*")
                .replaceAll("\\\\b(?:power|raised\\\\s+to)\\\\b", "^")
                .replaceAll("\\\\bx\\\\b", "*")
                .replaceAll("×", "*")
                .replaceAll("÷", "/")
                .replaceAll("[^0-9+\\\\-*/^().%\\\\s]", "")
                .replaceAll("\\\\s+", "")
                .trim();

            if (!expr.matches(".*[+\\\\-*/^%].*") || expr.length() < 3) return "";
            double result = evalMathExpr(expr);
            if (Double.isNaN(result) || Double.isInfinite(result)) return "";
            String formatted = formatMathResult(result);
            return isHindi ? "इसका उत्तर " + formatted + " है, सर।" : "The answer is " + formatted + ", sir.";
        } catch (Exception ignored) {
            return "";
        }
    }

    private static String formatMathResult(double val) {
        if (Math.abs(val - Math.rint(val)) < 1e-9 && Math.abs(val) < 9e15) {
            return Long.toString(Math.round(val));
        }
        return String.format(Locale.US, "%.4f", val).replaceAll("0+$", "").replaceAll("\\\\.$", "");
    }

    private static double evalMathExpr(final String str) {
        return new Object() {
            int pos = -1, ch;
            void nextChar() { ch = (++pos < str.length()) ? str.charAt(pos) : -1; }
            boolean eat(int charToEat) {
                while (ch == ' ') nextChar();
                if (ch == charToEat) { nextChar(); return true; }
                return false;
            }
            double parse() {
                nextChar();
                double x = parseExpression();
                if (pos < str.length()) throw new RuntimeException("Unexpected");
                return x;
            }
            double parseExpression() {
                double x = parseTerm();
                for (;;) {
                    if (eat('+')) x += parseTerm();
                    else if (eat('-')) x -= parseTerm();
                    else return x;
                }
            }
            double parseTerm() {
                double x = parseFactor();
                for (;;) {
                    if (eat('*')) x *= parseFactor();
                    else if (eat('/')) x /= parseFactor();
                    else if (eat('%')) x %= parseFactor();
                    else return x;
                }
            }
            double parseFactor() {
                if (eat('+')) return parseFactor();
                if (eat('-')) return -parseFactor();
                double x;
                int startPos = this.pos;
                if (eat('(')) {
                    x = parseExpression();
                    eat(')');
                } else if ((ch >= '0' && ch <= '9') || ch == '.') {
                    while ((ch >= '0' && ch <= '9') || ch == '.') nextChar();
                    x = Double.parseDouble(str.substring(startPos, this.pos));
                } else {
                    throw new RuntimeException("Unexpected");
                }
                if (eat('^')) x = Math.pow(x, parseFactor());
                return x;
            }
        }.parse();
    }

    public static boolean isPersonalOrIncompleteQuery(String cleanQ) {
        if (cleanQ == null) return true;
        String lower = cleanQ.toLowerCase(Locale.ROOT).replaceAll("[?।!.,]+$", "").trim();
        if (lower.length() < 3) return true;
        if (lower.matches("^(?:what|who|where|when|why|how|which|what\\\\s+is|who\\\\s+is|where\\\\s+is|define|definition|explain|tell\\\\s+me|my|your|name|is|are|was|the|a|an|of|love|hai|hain|yeh|woh|matlab|movie|film|movie\\\\s+hai|hello|ok|okay|hmm|hm|क्या|कौन|कहाँ|कब|मेरा|नाम|है|हैं|मतलब)$")) {
            return true;
        }
        String[] words = lower.split("\\\\s+");
        if (words.length >= 2) {
            String last = words[words.length - 1];
            if (last.matches("^(?:is|are|was|were|the|a|an|of|to|for|with|in|on|at|that|which|definition|meaning|क्या|का|की|के|को|से|में)$")) {
                return true;
            }
        }
        if (lower.matches(".*\\\\b(?:my|mine|me|am\\\\s+i|your|yours)\\\\b.*")) {
            return true;
        }
        return cleanQ.matches(".*(?:मेरा|मेरी|मेरे|तुम्हारा|आपका|मैं\\\\s+कौन).*");
    }

    private static String detectLangFromText(String text, String langCode) {
        if (text != null) {
            if (text.matches(".*(?:मराठी|आहे|काय|कसे|नाही|सांगा|प्रश्न|उत्तर|मध्ये|साठी|पासून|ळ).*")) return "mr";
            if (text.matches(".*[\\\\u0900-\\\\u097F].*")) return "hi";
            if (text.matches(".*[\\\\u0980-\\\\u09FF].*")) return "bn";
            if (text.matches(".*[\\\\u0B80-\\\\u0BFF].*")) return "ta";
            if (text.matches(".*[\\\\u0C00-\\\\u0C7F].*")) return "te";
            if (text.matches(".*[\\\\u0A80-\\\\u0AFF].*")) return "gu";
            if (text.matches(".*[\\\\u0600-\\\\u06FF].*")) return "ar";
            if (text.toLowerCase(Locale.ROOT).matches(".*\\\\b(?:mera|meri|tumhara|aapka|naam|kya|kaun|kahan|kab|kaise|batao|bataiye|kitne|baj|samay|hai|hain|karo)\\\\b.*")) {
                return "hi";
            }
        }
        if (langCode != null && !langCode.trim().isEmpty()) {
            String base = langCode.trim().toLowerCase(Locale.ROOT).split("[-_]")[0];
            if (base.length() == 2) return base;
        }
        return "en";
    }

    private static String cleanQuestion(String q) {
        String s = q.trim()
            .replaceFirst("^(?i)(?:hey|ok|okay|hi)[,\\\\s]+jarvis[,\\\\s:-]*", "")
            .replaceFirst("^(?i)(?:tell me|can you tell me|please tell me|do you know|search|google|find out|batao|bataiye)\\\\s+", "")
            .trim();
        return s.isEmpty() ? q.trim() : s;
    }

    private static String tryCuratedAnswer(String q, boolean isHindi) {
        String lower = q.toLowerCase(Locale.ROOT);
        if (lower.contains("gravitation") || lower.matches(".*\\\\bgravity\\\\b.*") || q.contains("गुरुत्वाकर्षण")) {
            return isHindi
                ? "गुरुत्वाकर्षण प्रकृति का वह आकर्षण बल है जिसके कारण द्रव्यमान वाली दो वस्तुएं एक-दूसरे को अपनी ओर खींचती हैं।"
                : "Gravitation is the universal force of attraction acting between all objects with mass or energy, keeping planets in orbit and giving objects weight on Earth.";
        }
        if (lower.contains("photosynthesis") || q.contains("प्रकाश संश्लेषण")) {
            return isHindi
                ? "प्रकाश संश्लेषण वह प्रक्रिया है जिससे हरे पौधे सूर्य के प्रकाश, पानी और कार्बन डाइऑक्साइड से भोजन बनाते हैं।"
                : "Photosynthesis is the biological process by which green plants convert sunlight, water, and carbon dioxide into glucose and oxygen.";
        }
        boolean namesForeignCountry = lower.matches(".*\\\\b(?:uk|britain|england|canada|pakistan|japan|australia|israel|france|germany|italy|nepal|bangladesh|sri\\\\s*lanka|china|russia|usa|united\\\\s+states|america|ukraine|brazil|turkey)\\\\b.*");
        if ((lower.contains("prime minister") || lower.matches(".*\\\\bpm\\\\b.*") || q.contains("प्रधानमंत्री"))
            && (lower.contains("india") || lower.contains("bharat") || q.contains("भारत") || !namesForeignCountry)) {
            return isHindi
                ? "भारत के वर्तमान प्रधानमंत्री नरेंद्र मोदी हैं।"
                : "The current Prime Minister of India is Narendra Modi.";
        }
        if ((lower.contains("president") || q.contains("राष्ट्रपति"))
            && (lower.contains("india") || lower.contains("bharat") || q.contains("भारत") || !namesForeignCountry)) {
            return isHindi
                ? "भारत की वर्तमान राष्ट्रपति द्रौपदी मुर्मू हैं।"
                : "The current President of India is Droupadi Murmu.";
        }
        if ((lower.contains("capital") || q.contains("राजधानी"))
            && (lower.contains("india") || lower.contains("bharat") || q.contains("भारत"))) {
            return isHindi
                ? "भारत की राजधानी नई दिल्ली है।"
                : "The capital of India is New Delhi.";
        }
        if ((lower.contains("president") || q.contains("राष्ट्रपति"))
            && (lower.contains("usa") || lower.contains("united states") || lower.contains("america") || q.contains("अमेरिका"))) {
            return isHindi
                ? "संयुक्त राज्य अमेरिका के राष्ट्रपति डोनाल्ड ट्रंप हैं।"
                : "The President of the United States is Donald Trump.";
        }
        if (lower.contains("ceo") && lower.contains("google")) {
            return "The CEO of Google is Sundar Pichai.";
        }
        if (lower.contains("ceo") && (lower.contains("microsoft"))) {
            return "The CEO of Microsoft is Satya Nadella.";
        }
        if (lower.contains("ceo") && lower.contains("apple")) {
            return "The CEO of Apple is Tim Cook.";
        }
        if (lower.contains("ceo") && (lower.contains("tesla") || lower.contains("spacex"))) {
            return "The CEO of Tesla and SpaceX is Elon Musk.";
        }
        return "";
    }

    private static String httpGet(String urlStr) throws Exception {
        HttpURLConnection conn = null;
        try {
            URL url = new URL(urlStr);
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("GET");
            conn.setConnectTimeout(2000);
            conn.setReadTimeout(2600);
            conn.setRequestProperty("Accept", "application/json");
            conn.setRequestProperty("User-Agent", "JarvisAssistant/1.0 (Android)");
            int code = conn.getResponseCode();
            if (code < 200 || code >= 300) return "";
            InputStream is = conn.getInputStream();
            BufferedReader br = new BufferedReader(new InputStreamReader(is, StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            String line;
            while ((line = br.readLine()) != null) {
                sb.append(line).append('\\n');
            }
            br.close();
            return sb.toString();
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private static String queryDuckDuckGo(String q) throws Exception {
        String url = "https://api.duckduckgo.com/?q=" + Uri.encode(q) + "&format=json&no_html=1&skip_disambig=1";
        String raw = httpGet(url);
        if (raw.isEmpty()) return "";
        JSONObject obj = new JSONObject(raw);
        String ans = obj.optString("Answer", "").trim();
        if (!ans.isEmpty()) return ans;
        String abs = obj.optString("AbstractText", "").trim();
        if (!abs.isEmpty()) return abs;
        JSONArray related = obj.optJSONArray("RelatedTopics");
        if (related != null && related.length() > 0) {
            for (int i = 0; i < Math.min(3, related.length()); i++) {
                JSONObject rt = related.optJSONObject(i);
                if (rt != null) {
                    String txt = rt.optString("Text", "").trim();
                    if (!txt.isEmpty() && txt.length() > 16) {
                        return txt;
                    }
                }
            }
        }
        return "";
    }

    private static boolean userAskedAboutEntertainment(String q) {
        String lower = q.toLowerCase(Locale.ROOT);
        return lower.matches(".*\\\\b(movie|film|cinema|actor|actress|song|album|serial|series|show|web\\\\s+series|soundtrack)\\\\b.*")
            || q.contains("मूवी") || q.contains("फिल्म") || q.contains("गाना");
    }

    private static boolean isEntertainmentTitleOrExtract(String title, String text) {
        String t = (title != null ? title : "").toLowerCase(Locale.ROOT);
        String s = (text != null ? text : "").toLowerCase(Locale.ROOT);
        if (t.matches(".*\\\\((?:.*\\\\bfilm\\\\b.*|.*\\\\bmovie\\\\b.*|.*\\\\bsong\\\\b.*|.*\\\\balbum\\\\b.*|.*\\\\btv series\\\\b.*|.*\\\\bseries\\\\b.*)\\\\).*")) {
            return true;
        }
        return s.matches(".*\\\\b(?:is a (?:\\\\d{4} )?(?:south )?(?:indian|korean|american|british|japanese)? ?(?:hindi|english|tamil|telugu|malayalam|kannada|korean)?-?(?:language )?(?:streaming )?(?:television )?(?:film|movie|drama|series|web series|tv series)|netflix|directed by|box office|soundtrack album)\\\\b.*");
    }

    private static String queryWikipedia(String q, String lang) throws Exception {
        String searchQuery = q
            .replaceFirst("(?i)^(?:who is|what is|where is|when was|tell me about|explain|define|definition of|meaning of)\\\\s+(?:the\\\\s+)?", "")
            .replaceAll("[?।]+$", "")
            .trim();
        if (searchQuery.isEmpty()) searchQuery = q;

        boolean allowEntertainment = userAskedAboutEntertainment(q);

        String searchUrl = "https://" + lang + ".wikipedia.org/w/api.php?action=query&list=search&srsearch="
            + Uri.encode(searchQuery) + "&format=json&utf8=1&srlimit=4";
        String searchRaw = httpGet(searchUrl);
        if (searchRaw.isEmpty()) return "";
        JSONObject searchJson = new JSONObject(searchRaw);
        JSONObject queryObj = searchJson.optJSONObject("query");
        if (queryObj == null) return "";
        JSONArray results = queryObj.optJSONArray("search");
        if (results == null || results.length() == 0) return "";

        String title = "";
        for (int i = 0; i < results.length(); i++) {
            JSONObject item = results.optJSONObject(i);
            if (item == null) continue;
            String candTitle = item.optString("title", "").trim();
            String candSnippet = item.optString("snippet", "").replaceAll("<[^>]+>", " ");
            if (candTitle.isEmpty()) continue;
            if (!allowEntertainment && isEntertainmentTitleOrExtract(candTitle, candSnippet)) {
                continue;
            }
            title = candTitle;
            break;
        }
        if (title.isEmpty()) return "";

        String lower = q.toLowerCase(Locale.ROOT);
        boolean isOfficeQuery = lower.matches(".*\\\\b(who|pm|prime minister|president|ceo|chief minister|cm|governor|king|queen|founder)\\\\b.*")
            || q.contains("कौन") || q.contains("प्रधानमंत्री") || q.contains("राष्ट्रपति");

        String incumbent = "";
        if (isOfficeQuery && "en".equals(lang)) {
            incumbent = extractInfoboxIncumbent(title);
        }

        String summaryUrl = "https://" + lang + ".wikipedia.org/api/rest_v1/page/summary/" + Uri.encode(title.replace(" ", "_"));
        String summaryRaw = httpGet(summaryUrl);
        String summaryExtract = "";
        if (!summaryRaw.isEmpty()) {
            JSONObject sumObj = new JSONObject(summaryRaw);
            String rawExtract = sumObj.optString("extract", "").trim();
            if (!allowEntertainment && isEntertainmentTitleOrExtract(title, rawExtract)) {
                return "";
            }
            summaryExtract = trimToTwoSentences(rawExtract);
        }

        if (!incumbent.isEmpty()) {
            if (!summaryExtract.isEmpty() && !summaryExtract.toLowerCase(Locale.ROOT).contains(incumbent.toLowerCase(Locale.ROOT))) {
                return "The current " + title + " is " + incumbent + ". " + summaryExtract;
            }
            return "The current " + title + " is " + incumbent + ".";
        }
        return summaryExtract;
    }

    private static String extractInfoboxIncumbent(String title) {
        try {
            String revUrl = "https://en.wikipedia.org/w/api.php?action=query&prop=revisions&rvprop=content&rvsection=0&titles="
                + Uri.encode(title.replace(" ", "_")) + "&format=json";
            String raw = httpGet(revUrl);
            if (raw.isEmpty()) return "";
            JSONObject root = new JSONObject(raw);
            JSONObject pages = root.optJSONObject("query") != null ? root.optJSONObject("query").optJSONObject("pages") : null;
            if (pages == null || pages.length() == 0) return "";
            String firstKey = pages.keys().next();
            JSONObject page = pages.optJSONObject(firstKey);
            if (page == null) return "";
            JSONArray revs = page.optJSONArray("revisions");
            if (revs == null || revs.length() == 0) return "";
            String wikitext = revs.getJSONObject(0).optString("*", "");
            if (wikitext.isEmpty()) return "";

            Pattern p = Pattern.compile(
                "(?im)^\\\\s*\\\\|\\\\s*(?:incumbent|officeholder|ceo|chief_executive|leader_name1?|president|prime_minister)\\\\s*=\\\\s*(.+)$"
            );
            Matcher m = p.matcher(wikitext);
            if (m.find()) {
                String val = m.group(1);
                if (val != null) {
                    val = val.replaceAll("<ref[^>]*>[\\\\s\\\\S]*?</ref>", "")
                        .replaceAll("<ref[^/>]*/>", "")
                        .replaceAll("<[^>]+>", " ")
                        .replaceAll("\\\\{\\\\{[^{}]*\\\\}\\\\}", "")
                        .replaceAll("\\\\[\\\\[[^|\\\\]]+\\\\|([^\\\\]]+)\\\\]\\\\]", "$1")
                        .replaceAll("\\\\[\\\\[([^\\\\]]+)\\\\]\\\\]", "$1")
                        .replaceAll("'+", "")
                        .replaceAll("\\\\s+", " ")
                        .trim();
                    if (!val.isEmpty() && val.length() < 80) {
                        return val;
                    }
                }
            }
        } catch (Exception ignored) {
        }
        return "";
    }

    private static String trimToTwoSentences(String text) {
        if (text == null) return "";
        String cleaned = text.replaceAll("\\\\s+", " ").trim();
        if (cleaned.isEmpty()) return "";
        String[] parts = cleaned.split("(?<=[.!?।])\\\\s+");
        if (parts.length <= 2) {
            return cleaned.length() > 300 ? cleaned.substring(0, 297) + "..." : cleaned;
        }
        String joined = parts[0] + " " + parts[1];
        return joined.length() > 300 ? joined.substring(0, 297) + "..." : joined;
    }
}
`;
fs.writeFileSync(knowledgeEnginePath, knowledgeEngineCode);

// 3c. Generate JarvisCommandHelper.java for shared native actions (Background Service + MainActivity Bridge)
const commandHelperPath = path.join(javaDir, 'JarvisCommandHelper.java');
const commandHelperCode = `package com.jarvis.assistant;

import android.Manifest;
import android.app.ActivityManager;
import android.app.ActivityOptions;
import android.app.AlarmManager;
import android.app.KeyguardManager;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.SearchManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.database.Cursor;
import android.hardware.camera2.CameraManager;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.media.browse.MediaBrowser;
import android.media.session.MediaController;
import android.media.session.MediaSessionManager;
import android.media.session.PlaybackState;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.NetworkInfo;
import android.net.Uri;
import android.net.wifi.WifiManager;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.provider.AlarmClock;
import android.provider.ContactsContract;
import android.provider.MediaStore;
import android.provider.Settings;
import android.telecom.TelecomManager;
import android.telephony.TelephonyManager;
import android.view.KeyEvent;
import androidx.core.content.ContextCompat;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.JSONObject;

public class JarvisCommandHelper {
    public static boolean isNetworkAvailable(Context ctx) {
        if (ctx == null) return true;
        try {
            ConnectivityManager cm = (ConnectivityManager) ctx.getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) return false;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                Network net = cm.getActiveNetwork();
                if (net == null) return false;
                NetworkCapabilities caps = cm.getNetworkCapabilities(net);
                if (caps == null) return false;
                return caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)
                    || caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR)
                    || caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET)
                    || caps.hasTransport(NetworkCapabilities.TRANSPORT_BLUETOOTH);
            }
            @SuppressWarnings("deprecation")
            NetworkInfo ni = cm.getActiveNetworkInfo();
            @SuppressWarnings("deprecation")
            boolean connected = ni != null && ni.isConnected();
            return connected;
        } catch (Throwable ignored) {
            return true;
        }
    }

    public static boolean launchIntentSafely(Context ctx, Intent intent) {
        if (ctx == null || intent == null) return false;
        intent.addFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK |
            Intent.FLAG_ACTIVITY_CLEAR_TOP |
            Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED
        );
        if (JarvisAccessibilityService.launchActivityFromService(intent)) {
            return true;
        }
        try {
            if (Build.VERSION.SDK_INT >= 34) {
                try {
                    ActivityOptions opts = ActivityOptions.makeBasic();
                    java.lang.reflect.Method m = ActivityOptions.class.getMethod(
                        "setPendingIntentBackgroundActivityStartMode", int.class
                    );
                    m.invoke(opts, 1);
                    Bundle b = opts.toBundle();
                    PendingIntent pi = PendingIntent.getActivity(
                        ctx,
                        (int) (System.currentTimeMillis() & 0x7FFF),
                        intent,
                        PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT,
                        b
                    );
                    pi.send();
                    return true;
                } catch (Exception ignored) {
                }
            }
            ctx.startActivity(intent);
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    public static void wakeScreenBriefly(Context ctx, long ms) {
        try {
            PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
            if (pm != null && !pm.isInteractive()) {
                @SuppressWarnings("deprecation")
                PowerManager.WakeLock wl = pm.newWakeLock(
                    PowerManager.FULL_WAKE_LOCK | PowerManager.ACQUIRE_CAUSES_WAKEUP | PowerManager.ON_AFTER_RELEASE,
                    "Jarvis::WakeScreenLock"
                );
                wl.setReferenceCounted(false);
                wl.acquire(Math.max(3000L, Math.min(15000L, ms)));
            }
        } catch (Exception ignored) {
        }
    }

    public static boolean saveDeviceLockPin(Context ctx, String pin) {
        if (ctx == null || pin == null) return false;
        String digits = pin.replaceAll("[^0-9]", "");
        if (digits.length() < 4 || digits.length() > 12) return false;
        ctx.getSharedPreferences("jarvis_prefs", Context.MODE_PRIVATE)
            .edit()
            .putString("deviceLockPin", digits)
            .apply();
        return true;
    }

    public static String getDeviceLockPin(Context ctx) {
        if (ctx == null) return "";
        return ctx.getSharedPreferences("jarvis_prefs", Context.MODE_PRIVATE).getString("deviceLockPin", "");
    }

    public static boolean hasDeviceLockPin(Context ctx) {
        String p = getDeviceLockPin(ctx);
        return p != null && p.length() >= 4;
    }

    public static boolean saveUserName(Context ctx, String name) {
        if (ctx == null || name == null) return false;
        String clean = name.trim();
        if (clean.length() < 2) return false;
        ctx.getSharedPreferences("jarvis_prefs", Context.MODE_PRIVATE)
            .edit()
            .putString("userName", clean)
            .apply();
        return true;
    }

    public static String getUserName(Context ctx) {
        if (ctx == null) return "";
        return ctx.getSharedPreferences("jarvis_prefs", Context.MODE_PRIVATE).getString("userName", "");
    }

    public static boolean saveOwnerProfileJson(Context ctx, String jsonStr) {
        if (ctx == null || jsonStr == null) return false;
        try {
            org.json.JSONObject obj = new org.json.JSONObject(jsonStr);
            String fullName = obj.optString("fullName", "").trim();
            SharedPreferences.Editor ed = ctx.getSharedPreferences("jarvis_prefs", Context.MODE_PRIVATE).edit();
            ed.putString("ownerProfileJson", obj.toString());
            if (fullName.length() >= 2) {
                ed.putString("userName", fullName);
            }
            ed.apply();
            return true;
        } catch (Exception ignored) {
            ctx.getSharedPreferences("jarvis_prefs", Context.MODE_PRIVATE)
                .edit()
                .putString("ownerProfileJson", jsonStr)
                .apply();
            return true;
        }
    }

    public static String getOwnerProfileJson(Context ctx) {
        org.json.JSONObject out = new org.json.JSONObject();
        try {
            out.put("fullName", "Hashmi Syed Adnan Mohammed");
            out.put("familyName", "Hashmi Family (हाश्मी खानदान)");
            out.put("familyMembers", "Father: Hashmi Syed Mohammed Yakub | Brothers: Ayaan Hashmi, Firoz Hashmi | Sisters: Mehak Hashmi, Masira Hashmi | Order (Eldest to Youngest): 1. Mehak Hashmi (eldest sister), 2. Hashmi Syed Adnan Mohammed (me), 3. Ayaan Hashmi, 4. Firoz Hashmi, 5. Masira Hashmi (youngest sister)");
            out.put("preferences", "Age: 16 years | Date of Birth: 5 January 2010 (5 जनवरी 2010) | Language: Hindi & English");
            out.put("notes", "Hands-free Iron Man style personal profile loaded with family tree and birth details.");
            out.put("photos", new org.json.JSONArray());
        } catch (Exception ignored) {
        }
        if (ctx == null) return out.toString();
        SharedPreferences prefs = ctx.getSharedPreferences("jarvis_prefs", Context.MODE_PRIVATE);
        String stored = prefs.getString("ownerProfileJson", "").trim();
        if (!stored.isEmpty()) {
            try {
                org.json.JSONObject saved = new org.json.JSONObject(stored);
                String[] keys = new String[]{ "fullName", "familyName", "familyMembers", "preferences", "notes" };
                for (String k : keys) {
                    String v = saved.optString(k, "").trim();
                    if (!v.isEmpty()) out.put(k, v);
                }
                if (saved.optJSONArray("photos") != null) {
                    out.put("photos", saved.optJSONArray("photos"));
                }
                return out.toString();
            } catch (Exception ignored) {
            }
        }
        String fallbackName = prefs.getString("userName", "").trim();
        if (!fallbackName.isEmpty()) {
            try {
                out.put("fullName", fallbackName);
            } catch (Exception ignored) {
            }
        }
        return out.toString();
    }

    public static String performUiControl(Context ctx, String action, String target, String inputText) {
        if (ctx == null) return "error";
        if (!JarvisAccessibilityService.isEnabled(ctx)) {
            return "needs_accessibility";
        }
        return JarvisAccessibilityService.performGlobalUiAction(action, target, inputText);
    }

    public static String setTimer(Context ctx, int seconds, String label) {
        if (ctx == null) return "error";
        int safeSec = Math.max(1, Math.min(86400, seconds));
        String safeLabel = (label != null && !label.trim().isEmpty()) ? label.trim() : "Jarvis Timer";
        try {
            Intent intent = new Intent(AlarmClock.ACTION_SET_TIMER);
            intent.putExtra(AlarmClock.EXTRA_LENGTH, safeSec);
            intent.putExtra(AlarmClock.EXTRA_MESSAGE, safeLabel);
            intent.putExtra(AlarmClock.EXTRA_SKIP_UI, true);
            if (launchIntentSafely(ctx, intent)) {
                return "ok:timer";
            }
            Intent fallback = new Intent(AlarmClock.ACTION_SET_TIMER);
            fallback.putExtra(AlarmClock.EXTRA_LENGTH, safeSec);
            fallback.putExtra(AlarmClock.EXTRA_MESSAGE, safeLabel);
            if (launchIntentSafely(ctx, fallback)) {
                return "ok:timer_ui";
            }
        } catch (Exception ignored) {
        }
        return openAppByName(ctx, "clock", "com.sec.android.app.clockpackage,com.google.android.deskclock", "") ? "ok:clock_opened" : "open_failed";
    }

    public static String setAlarm(Context ctx, int hour, int minute, String label) {
        if (ctx == null) return "error";
        int safeHour = Math.max(0, Math.min(23, hour));
        int safeMin = Math.max(0, Math.min(59, minute));
        String safeLabel = (label != null && !label.trim().isEmpty()) ? label.trim() : "Jarvis Alarm";
        try {
            Intent intent = new Intent(AlarmClock.ACTION_SET_ALARM);
            intent.putExtra(AlarmClock.EXTRA_HOUR, safeHour);
            intent.putExtra(AlarmClock.EXTRA_MINUTES, safeMin);
            intent.putExtra(AlarmClock.EXTRA_MESSAGE, safeLabel);
            intent.putExtra(AlarmClock.EXTRA_SKIP_UI, true);
            if (launchIntentSafely(ctx, intent)) {
                return "ok:alarm";
            }
            Intent fallback = new Intent(AlarmClock.ACTION_SET_ALARM);
            fallback.putExtra(AlarmClock.EXTRA_HOUR, safeHour);
            fallback.putExtra(AlarmClock.EXTRA_MINUTES, safeMin);
            fallback.putExtra(AlarmClock.EXTRA_MESSAGE, safeLabel);
            if (launchIntentSafely(ctx, fallback)) {
                return "ok:alarm_ui";
            }
        } catch (Exception ignored) {
        }
        return openAppByName(ctx, "clock", "com.sec.android.app.clockpackage,com.google.android.deskclock", "") ? "ok:clock_opened" : "open_failed";
    }

    public static String getCurrentScreenText(Context ctx) {
        return JarvisAccessibilityService.captureVisibleScreenText();
    }

    public static String openCameraAndCapture(Context ctx, boolean useFrontCamera) {
        if (ctx == null) return "error";
        boolean a11y = JarvisAccessibilityService.isEnabled(ctx);
        if (a11y) {
            JarvisAccessibilityService.armCameraSelfieCapture(useFrontCamera, 12000L);
        }
        try {
            Intent camIntent = new Intent(MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA);
            camIntent.putExtra("android.intent.extras.CAMERA_FACING", useFrontCamera ? 1 : 0);
            camIntent.putExtra("android.intent.extras.LENS_FACING_FRONT", useFrontCamera ? 1 : 0);
            camIntent.putExtra("android.intent.extra.USE_FRONT_CAMERA", useFrontCamera);
            if (launchIntentSafely(ctx, camIntent)) {
                return a11y ? "ok:camera_armed" : "ok:camera_opened";
            }
        } catch (Exception ignored) {
        }
        try {
            Intent capIntent = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
            capIntent.putExtra("android.intent.extras.CAMERA_FACING", useFrontCamera ? 1 : 0);
            capIntent.putExtra("android.intent.extras.LENS_FACING_FRONT", useFrontCamera ? 1 : 0);
            if (launchIntentSafely(ctx, capIntent)) {
                return "ok:camera_capture";
            }
        } catch (Exception ignored) {
        }
        boolean opened = openAppByName(ctx, "camera", "com.sec.android.app.camera,com.google.android.GoogleCamera", "");
        return opened ? "ok:camera_opened" : "open_failed";
    }

    public static boolean isUnsafeSecurityOrPiracyRequest(String rawText) {
        if (rawText == null || rawText.trim().isEmpty()) return false;
        String lower = rawText.toLowerCase(Locale.ROOT);
        boolean wantsModOrCrack = lower.matches(".*\\\\b(?:mod|modded|cracked|crack|hacked|pirated|unlocked|nulled|cheat|bypass)\\\\b.*")
            && (lower.matches(".*\\\\b(?:apk|app|apps|game|games|software|version|premium|pro|vip|license|subscription|moviebox|freefire|bgmi|pubg|spotify|netflix|instagram|whatsapp)\\\\b.*")
                || lower.contains("download") || lower.contains("install"));
        boolean devnagMod = (rawText.contains("मॉड") || rawText.contains("क्रैक") || rawText.contains("हैक"))
            && (rawText.contains("एपीके") || rawText.contains("ऐप") || rawText.contains("डाउनलोड") || rawText.contains("गेम"));
        boolean wantsPhoneHack = (lower.matches(".*\\\\b(?:hack|spy|breach|track|hijack|tap|monitor|read)\\\\b.*")
                && lower.matches(".*\\\\b(?:phone|mobile|device|account|whatsapp|instagram|facebook|gmail|wifi|camera|calls?|someone|friend|girlfriend|boyfriend|kisi|dusre)\\\\b.*"))
            || (rawText.contains("हैक") && (rawText.contains("फोन") || rawText.contains("मोबाइल") || rawText.contains("व्हाट्सएप") || rawText.contains("अकाउंट") || rawText.contains("दूसरे") || rawText.contains("किसी")));
        return wantsModOrCrack || devnagMod || wantsPhoneHack;
    }

    public static String openDownloadFlow(Context ctx, String query, String explicitUrl, boolean autoTapDownload) {
        if (ctx == null) return "error";
        if (isUnsafeSecurityOrPiracyRequest(query)) {
            return "refused:safety_policy";
        }
        String cleanQuery = query != null ? query.trim() : "";
        String url = explicitUrl != null ? explicitUrl.trim() : "";
        boolean preferPlayStore = false;
        if (url.isEmpty() || (!url.startsWith("http://") && !url.startsWith("https://") && !url.startsWith("market://"))) {
            String low = cleanQuery.toLowerCase(Locale.ROOT);
            String strippedTerm = cleanQuery
                .replaceAll("(?i)\\\\b(?:chupchap|quietly|silently|from\\\\s+play\\\\s*store|play\\\\s*store\\\\s+se|play\\\\s*store|playstore|download|install|apk|app|karo|kar\\\\s*do|kar\\\\s*lena)\\\\b", " ")
                .replaceAll("\\\\s+", " ")
                .trim();
            boolean isExplicitWebApk = low.contains("moviebox") || low.contains("movie box") || low.contains("subscription") || low.contains("website") || low.contains("apk");
            if ((low.contains("play store") || low.contains("playstore") || !isExplicitWebApk) && !strippedTerm.isEmpty()) {
                preferPlayStore = true;
                url = "https://play.google.com/store/search?q=" + Uri.encode(strippedTerm) + "&c=apps";
            } else if (!cleanQuery.isEmpty()) {
                String suffix = (low.contains("download") || low.contains("link") || low.contains("subscription")) ? "" : " official download link";
                url = "https://www.google.com/search?q=" + Uri.encode(cleanQuery + suffix);
            } else {
                url = "https://www.google.com";
            }
        }
        if (autoTapDownload && JarvisAccessibilityService.isEnabled(ctx)) {
            JarvisAccessibilityService.armAutoDownloadTap(cleanQuery, 18000L);
        }
        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
        if (preferPlayStore) {
            try {
                PackageManager pm = ctx.getPackageManager();
                pm.getPackageInfo("com.android.vending", 0);
                intent.setPackage("com.android.vending");
            } catch (Exception ignored) {
            }
        }
        boolean opened = launchIntentSafely(ctx, intent);
        if (!opened && intent.getPackage() != null) {
            intent.setPackage(null);
            opened = launchIntentSafely(ctx, intent);
        }
        return opened ? "ok:" + url : "open_failed";
    }

    public static boolean openOverlaySettings(Context ctx) {
        if (ctx == null) return false;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                Intent intent = new Intent(
                    Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                    Uri.parse("package:" + ctx.getPackageName())
                );
                return launchIntentSafely(ctx, intent);
            }
        } catch (Exception ignored) {
        }
        return false;
    }

    public static boolean openAccessibilitySettings(Context ctx) {
        if (ctx == null) return false;
        try {
            Intent intent = new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS);
            return launchIntentSafely(ctx, intent);
        } catch (Exception ignored) {
        }
        return false;
    }

    public static boolean openNotificationListenerSettings(Context ctx) {
        if (ctx == null) return false;
        try {
            Intent intent = Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP_MR1
                ? new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)
                : new Intent(Settings.ACTION_SETTINGS);
            return launchIntentSafely(ctx, intent);
        } catch (Exception ignored) {
        }
        return false;
    }

    public static boolean setAutoReadNotifications(Context ctx, boolean enabled) {
        if (ctx == null) return false;
        ctx.getSharedPreferences("jarvis_prefs", Context.MODE_PRIVATE)
            .edit()
            .putBoolean("autoReadNotifications", enabled)
            .apply();
        return true;
    }

    public static boolean isAutoReadNotifications(Context ctx) {
        if (ctx == null) return true;
        return ctx.getSharedPreferences("jarvis_prefs", Context.MODE_PRIVATE)
            .getBoolean("autoReadNotifications", true);
    }

    public static boolean setAutoHangupAfterBusyCall(Context ctx, boolean enabled) {
        if (ctx == null) return false;
        ctx.getSharedPreferences("jarvis_prefs", Context.MODE_PRIVATE)
            .edit()
            .putBoolean("autoHangupBusyCall", enabled)
            .apply();
        return true;
    }

    public static boolean isAutoHangupAfterBusyCall(Context ctx) {
        if (ctx == null) return true;
        return ctx.getSharedPreferences("jarvis_prefs", Context.MODE_PRIVATE)
            .getBoolean("autoHangupBusyCall", true);
    }

    public static boolean setAutoWhatsAppAfterBusyCall(Context ctx, boolean enabled) {
        if (ctx == null) return false;
        ctx.getSharedPreferences("jarvis_prefs", Context.MODE_PRIVATE)
            .edit()
            .putBoolean("autoWhatsAppBusyCall", enabled)
            .apply();
        return true;
    }

    public static boolean isAutoWhatsAppAfterBusyCall(Context ctx) {
        if (ctx == null) return true;
        return ctx.getSharedPreferences("jarvis_prefs", Context.MODE_PRIVATE)
            .getBoolean("autoWhatsAppBusyCall", true);
    }

    public static boolean setBusyCallWhatsAppMessage(Context ctx, String msg) {
        if (ctx == null) return false;
        String clean = (msg == null || msg.trim().isEmpty())
            ? "Boss abhi busy hain, 5 minute ke baad phone lagao."
            : msg.trim();
        ctx.getSharedPreferences("jarvis_prefs", Context.MODE_PRIVATE)
            .edit()
            .putString("busyCallWhatsAppMsg", clean)
            .apply();
        return true;
    }

    public static String getBusyCallWhatsAppMessage(Context ctx) {
        if (ctx == null) return "Boss abhi busy hain, 5 minute ke baad phone lagao.";
        String val = ctx.getSharedPreferences("jarvis_prefs", Context.MODE_PRIVATE)
            .getString("busyCallWhatsAppMsg", "Boss abhi busy hain, 5 minute ke baad phone lagao.");
        return (val != null && !val.trim().isEmpty()) ? val.trim() : "Boss abhi busy hain, 5 minute ke baad phone lagao.";
    }

    public static boolean setProactiveCoachConfig(Context ctx, boolean enabled, int breakMinutes, String message, String suggestionsJson) {
        if (ctx == null) return false;
        int clampedMin = Math.max(1, Math.min(240, breakMinutes <= 0 ? 25 : breakMinutes));
        String cleanMsg = (message == null || message.trim().isEmpty())
            ? "बॉस, आप काफी देर से फोन देख रहे हैं। अब ज़रा 5-10 मिनट पढ़ाई कर लीजिए या थोड़ा आराम कर लीजिए।"
            : message.trim();
        String cleanSug = (suggestionsJson == null || !suggestionsJson.trim().startsWith("[")) ? "[]" : suggestionsJson.trim();
        ctx.getSharedPreferences("jarvis_prefs", Context.MODE_PRIVATE)
            .edit()
            .putBoolean("proactiveCoachEnabled", enabled)
            .putInt("screenBreakMinutes", clampedMin)
            .putString("screenBreakMessage", cleanMsg)
            .putString("customSuggestionsJson", cleanSug)
            .apply();
        return true;
    }

    public static boolean isProactiveCoachEnabled(Context ctx) {
        if (ctx == null) return true;
        return ctx.getSharedPreferences("jarvis_prefs", Context.MODE_PRIVATE)
            .getBoolean("proactiveCoachEnabled", true);
    }

    public static int getScreenBreakMinutes(Context ctx) {
        if (ctx == null) return 25;
        return Math.max(1, ctx.getSharedPreferences("jarvis_prefs", Context.MODE_PRIVATE).getInt("screenBreakMinutes", 25));
    }

    public static String getScreenBreakMessage(Context ctx) {
        if (ctx == null) return "बॉस, आप काफी देर से फोन देख रहे हैं। अब ज़रा 5-10 मिनट पढ़ाई कर लीजिए या थोड़ा आराम कर लीजिए।";
        String val = ctx.getSharedPreferences("jarvis_prefs", Context.MODE_PRIVATE)
            .getString("screenBreakMessage", "बॉस, आप काफी देर से फोन देख रहे हैं। अब ज़रा 5-10 मिनट पढ़ाई कर लीजिए या थोड़ा आराम कर लीजिए।");
        return (val != null && !val.trim().isEmpty()) ? val.trim() : "बॉस, आप काफी देर से फोन देख रहे हैं। अब ज़रा 5-10 मिनट पढ़ाई कर लीजिए या थोड़ा आराम कर लीजिए।";
    }

    public static String getCustomSuggestionsJson(Context ctx) {
        if (ctx == null) return "[]";
        String val = ctx.getSharedPreferences("jarvis_prefs", Context.MODE_PRIVATE).getString("customSuggestionsJson", "[]");
        return (val != null && val.trim().startsWith("[")) ? val.trim() : "[]";
    }

    public static String getScheduledRemindersJson(Context ctx) {
        if (ctx == null) return "[]";
        String val = ctx.getSharedPreferences("jarvis_prefs", Context.MODE_PRIVATE).getString("savedRemindersJson", "[]");
        return (val != null && val.trim().startsWith("[")) ? val.trim() : "[]";
    }

    public static String scheduleReminder(Context ctx, String text, long triggerAtMs, boolean daily) {
        if (ctx == null || text == null || text.trim().isEmpty()) return "error";
        try {
            long now = System.currentTimeMillis();
            long targetMs = triggerAtMs > now + 2000L ? triggerAtMs : (now + 60000L);
            String id = "rem-" + now + "-" + (int) (Math.random() * 1000);
            SharedPreferences prefs = ctx.getSharedPreferences("jarvis_prefs", Context.MODE_PRIVATE);
            org.json.JSONArray arr = new org.json.JSONArray(getScheduledRemindersJson(ctx));
            org.json.JSONObject item = new org.json.JSONObject();
            item.put("id", id);
            item.put("text", text.trim());
            item.put("triggerAtMs", targetMs);
            item.put("daily", daily);
            item.put("fired", false);
            arr.put(item);
            prefs.edit().putString("savedRemindersJson", arr.toString()).apply();

            try {
                AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
                if (am != null) {
                    Intent alarmIntent = new Intent(ctx, JarvisBootReceiver.class);
                    alarmIntent.setAction("com.jarvis.assistant.REMINDER_TRIGGER");
                    alarmIntent.putExtra("reminderId", id);
                    alarmIntent.putExtra("reminderText", text.trim());
                    int reqCode = id.hashCode();
                    int pFlags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                        ? PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                        : PendingIntent.FLAG_UPDATE_CURRENT;
                    PendingIntent pi = PendingIntent.getBroadcast(ctx, reqCode, alarmIntent, pFlags);
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                        try {
                            am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, targetMs, pi);
                        } catch (SecurityException se) {
                            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, targetMs, pi);
                        }
                    } else {
                        am.setExact(AlarmManager.RTC_WAKEUP, targetMs, pi);
                    }
                }
            } catch (Throwable ignored) {
            }
            return id;
        } catch (Exception e) {
            return "error";
        }
    }

    public static boolean deleteScheduledReminder(Context ctx, String reminderId) {
        if (ctx == null || reminderId == null) return false;
        try {
            org.json.JSONArray arr = new org.json.JSONArray(getScheduledRemindersJson(ctx));
            org.json.JSONArray next = new org.json.JSONArray();
            for (int i = 0; i < arr.length(); i++) {
                org.json.JSONObject item = arr.optJSONObject(i);
                if (item != null && !reminderId.equals(item.optString("id", ""))) {
                    next.put(item);
                }
            }
            ctx.getSharedPreferences("jarvis_prefs", Context.MODE_PRIVATE)
                .edit()
                .putString("savedRemindersJson", next.toString())
                .apply();
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    private static volatile String lastWaDispatchSig = "";
    private static volatile long lastWaDispatchAtMs = 0L;

    public interface UnlockCallback {
        void onResult(String status);
    }

    public static String lockPhoneScreen(Context ctx) {
        if (ctx == null) return "error";
        if (!JarvisAccessibilityService.isEnabled(ctx)) {
            return "needs_accessibility";
        }
        if (JarvisVoiceAuth.isOwnerLockActive(ctx) && !JarvisVoiceAuth.hasRecentOwnerLockVerification()) {
            if (!JarvisVoiceAuth.tryQuickMatchFromStandbyBuffer(ctx)) {
                return "needs_owner_voice_auth";
            }
        }
        return JarvisAccessibilityService.lockPhoneScreenNow();
    }

    public static void lockPhoneScreenAsync(Context ctx, UnlockCallback cb) {
        if (ctx == null) {
            if (cb != null) cb.onResult("error");
            return;
        }
        if (!JarvisAccessibilityService.isEnabled(ctx)) {
            if (cb != null) cb.onResult("needs_accessibility");
            return;
        }
        if (JarvisVoiceAuth.isOwnerLockActive(ctx) && !JarvisVoiceAuth.hasRecentOwnerLockVerification()) {
            JarvisVoiceAuth.verifyOwnerVoiceAsync(ctx, (matched, score, reason) -> {
                if (!matched) {
                    if (cb != null) cb.onResult("owner_mismatch:" + reason);
                    return;
                }
                String res = JarvisAccessibilityService.lockPhoneScreenNow();
                if (cb != null) cb.onResult("ok:" + res);
            });
            return;
        }
        String res = JarvisAccessibilityService.lockPhoneScreenNow();
        if (cb != null) cb.onResult("ok:" + res);
    }

    public static String unlockPhoneScreen(Context ctx) {
        wakeScreenBriefly(ctx, 5000L);
        KeyguardManager km = (KeyguardManager) ctx.getSystemService(Context.KEYGUARD_SERVICE);
        if (km != null && !km.isKeyguardLocked()) {
            return "already_unlocked";
        }
        if (!JarvisAccessibilityService.isEnabled(ctx)) {
            return "needs_accessibility";
        }
        String pin = getDeviceLockPin(ctx);
        if (km != null && km.isKeyguardSecure() && (pin == null || pin.length() < 4)) {
            return "no_pin_set";
        }
        if (JarvisVoiceAuth.isOwnerLockActive(ctx) && !JarvisVoiceAuth.hasRecentOwnerLockVerification()) {
            if (!JarvisVoiceAuth.tryQuickMatchFromStandbyBuffer(ctx)) {
                return "needs_owner_voice_auth";
            }
        }
        JarvisAccessibilityService.armPhoneUnlockAndRun(pin != null ? pin : "", null);
        JarvisAccessibilityService.triggerImmediateUnlock();
        return "ok:unlocking";
    }

    public static void unlockPhoneScreenAsync(Context ctx, UnlockCallback cb) {
        if (ctx == null) {
            if (cb != null) cb.onResult("error");
            return;
        }
        wakeScreenBriefly(ctx, 6000L);
        KeyguardManager km = (KeyguardManager) ctx.getSystemService(Context.KEYGUARD_SERVICE);
        if (km != null && !km.isKeyguardLocked()) {
            if (cb != null) cb.onResult("already_unlocked");
            return;
        }
        if (!JarvisAccessibilityService.isEnabled(ctx)) {
            if (cb != null) cb.onResult("needs_accessibility");
            return;
        }
        final String pin = getDeviceLockPin(ctx);
        if (km != null && km.isKeyguardSecure() && (pin == null || pin.length() < 4)) {
            if (cb != null) cb.onResult("no_pin_set");
            return;
        }
        if (JarvisVoiceAuth.isOwnerLockActive(ctx) && !JarvisVoiceAuth.hasRecentOwnerLockVerification()) {
            JarvisVoiceAuth.verifyOwnerVoiceAsync(ctx, (matched, score, reason) -> {
                if (!matched) {
                    if (cb != null) cb.onResult("owner_mismatch:" + reason);
                    return;
                }
                JarvisAccessibilityService.armPhoneUnlockAndRun(pin != null ? pin : "", null);
                JarvisAccessibilityService.triggerImmediateUnlock();
                if (cb != null) cb.onResult("ok:unlocking");
            });
            return;
        }
        JarvisAccessibilityService.armPhoneUnlockAndRun(pin != null ? pin : "", null);
        JarvisAccessibilityService.triggerImmediateUnlock();
        if (cb != null) cb.onResult("ok:unlocking");
    }

    public static boolean runAfterUnlockOrNow(Context ctx, Runnable task) {
        return runAfterUnlockOrNow(ctx, task, false, false);
    }

    public static boolean runAfterUnlockOrNow(Context ctx, Runnable task, boolean skipVoiceAuthForAutomation) {
        return runAfterUnlockOrNow(ctx, task, skipVoiceAuthForAutomation, false);
    }

    private static void waitUntilBackgroundTtsIdleThenRun(Runnable action, int attempt) {
        if (action == null) return;
        if (!JarvisBackgroundService.isTtsSpeaking || attempt >= 28) {
            action.run();
            return;
        }
        new Handler(Looper.getMainLooper()).postDelayed(() -> waitUntilBackgroundTtsIdleThenRun(action, attempt + 1), 160L);
    }

    public static boolean runAfterUnlockOrNow(Context ctx, Runnable task, boolean skipVoiceAuthForAutomation, boolean activateTouchShield) {
        if (ctx == null || task == null) return false;
        try {
            wakeScreenBriefly(ctx, 12000L);
            KeyguardManager km = (KeyguardManager) ctx.getSystemService(Context.KEYGUARD_SERVICE);
            if (km != null && km.isKeyguardLocked()) {
                final String pin = getDeviceLockPin(ctx);
                boolean a11yReady = JarvisAccessibilityService.isEnabled(ctx);
                long timeoutMs = skipVoiceAuthForAutomation ? 90000L : 25000L;
                if (a11yReady) {
                    boolean needsFreshVoiceAuth = !skipVoiceAuthForAutomation
                        && JarvisVoiceAuth.isOwnerLockActive(ctx)
                        && !JarvisVoiceAuth.hasRecentOwnerVerification()
                        && !JarvisVoiceAuth.tryQuickMatchFromStandbyBuffer(ctx);
                    if (needsFreshVoiceAuth) {
                        waitUntilBackgroundTtsIdleThenRun(() -> JarvisVoiceAuth.verifyOwnerVoiceAsync(ctx, (matched, score, reason) -> {
                            if (matched) {
                                JarvisVoiceAuth.markOwnerVerifiedNow();
                                JarvisBackgroundService.setDeferredPostUnlockTask(task);
                                JarvisAccessibilityService.armPhoneUnlockAndRun(pin != null ? pin : "", task, timeoutMs);
                                JarvisAccessibilityService.triggerImmediateUnlock();
                            }
                        }), 0);
                        return true;
                    }
                    JarvisBackgroundService.setDeferredPostUnlockTask(task);
                    JarvisAccessibilityService.armPhoneUnlockAndRun(pin != null ? pin : "", task, timeoutMs);
                    JarvisAccessibilityService.triggerImmediateUnlock();
                    return true;
                }
                JarvisBackgroundService.setDeferredPostUnlockTask(task);
                new Handler(Looper.getMainLooper()).postDelayed(task, 1100L);
                return true;
            }
            if (activateTouchShield) {
                JarvisFloatingOrb.showSecureTouchShield(ctx, "Sending busy message — Screen touch locked");
                JarvisAccessibilityService.armHardSecurityRelockTimeout(30000L);
            }
        } catch (Exception ignored) {
        }
        task.run();
        return false;
    }
    public static int getBatteryPercent(Context ctx) {
        try {
            Intent batteryStatus = ctx.registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
            if (batteryStatus != null) {
                int level = batteryStatus.getIntExtra(BatteryManager.EXTRA_LEVEL, -1);
                int scale = batteryStatus.getIntExtra(BatteryManager.EXTRA_SCALE, -1);
                if (level >= 0 && scale > 0) {
                    return Math.round((level * 100f) / scale);
                }
            }
        } catch (Exception ignored) {
        }
        return -1;
    }

    public static String getBatteryHealthLabel(int healthCode) {
        switch (healthCode) {
            case BatteryManager.BATTERY_HEALTH_GOOD: return "Good";
            case BatteryManager.BATTERY_HEALTH_OVERHEAT: return "Overheating";
            case BatteryManager.BATTERY_HEALTH_COLD: return "Cold";
            case BatteryManager.BATTERY_HEALTH_OVER_VOLTAGE: return "High Voltage";
            case BatteryManager.BATTERY_HEALTH_DEAD: return "Replace Soon";
            default: return "Normal";
        }
    }

    public static double getBatteryTempCelsius(Context ctx) {
        try {
            Intent bs = ctx.registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
            if (bs != null) {
                int rawTemp = bs.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, -1);
                if (rawTemp > 0) return Math.round(rawTemp) / 10.0;
            }
        } catch (Exception ignored) {}
        return -1.0;
    }

    public static long[] getInternalStorageBytes() {
        try {
            android.os.StatFs stat = new android.os.StatFs(android.os.Environment.getDataDirectory().getPath());
            return new long[]{ stat.getAvailableBytes(), stat.getTotalBytes() };
        } catch (Throwable ignored) {
            return new long[]{ -1L, -1L };
        }
    }

    public static String getPhoneDiagnosticsSummary(Context ctx, boolean isHindi, boolean includeWelcome) {
        int bat = getBatteryPercent(ctx);
        double tempC = getBatteryTempCelsius(ctx);
        boolean charging = false;
        String healthLabel = "Good";
        try {
            Intent bs = ctx.registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
            if (bs != null) {
                int status = bs.getIntExtra(BatteryManager.EXTRA_STATUS, -1);
                charging = status == BatteryManager.BATTERY_STATUS_CHARGING || status == BatteryManager.BATTERY_STATUS_FULL;
                healthLabel = getBatteryHealthLabel(bs.getIntExtra(BatteryManager.EXTRA_HEALTH, BatteryManager.BATTERY_HEALTH_GOOD));
            }
        } catch (Throwable ignored) {}

        double freeRamGb = -1.0;
        double totalRamGb = -1.0;
        try {
            ActivityManager am = (ActivityManager) ctx.getSystemService(Context.ACTIVITY_SERVICE);
            if (am != null) {
                ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo();
                am.getMemoryInfo(mi);
                freeRamGb = Math.round((mi.availMem / (1024.0 * 1024.0 * 1024.0)) * 10.0) / 10.0;
                totalRamGb = Math.round((mi.totalMem / (1024.0 * 1024.0 * 1024.0)) * 10.0) / 10.0;
            }
        } catch (Throwable ignored) {}

        long[] st = getInternalStorageBytes();
        double freeStGb = st[0] > 0 ? Math.round((st[0] / (1024.0 * 1024.0 * 1024.0)) * 10.0) / 10.0 : -1.0;
        boolean online = isNetworkAvailable(ctx);
        int unread = JarvisNotificationListenerService.getUnreadCount();
        String tNow = new SimpleDateFormat("hh:mm a", Locale.US).format(new Date());

        StringBuilder sb = new StringBuilder();
        if (includeWelcome) {
            sb.append(isHindi ? "आपका स्वागत है, सर। सभी फोन सिस्टम ऑनलाइन हैं। " : "Welcome back, Sir. All phone systems are online. ");
            sb.append(isHindi ? ("अभी " + tNow + " हुए हैं। ") : ("It is " + tNow + ". "));
        }
        if (bat >= 0) {
            sb.append(isHindi
                ? ("बैटरी " + bat + "%" + (charging ? " चार्ज हो रही है" : "") + ", ")
                : ("Battery is at " + bat + "%" + (charging ? " and charging" : "") + ", "));
        }
        if (tempC > 0) {
            sb.append(isHindi
                ? ("तापमान " + tempC + " डिग्री है, ")
                : ("temperature is " + tempC + " degrees Celsius, "));
        }
        if (freeRamGb > 0 && totalRamGb > 0) {
            sb.append(isHindi
                ? (freeRamGb + " GB रैम खाली है, ")
                : (freeRamGb + " GB RAM free, "));
        }
        if (freeStGb > 0) {
            sb.append(isHindi
                ? (freeStGb + " GB स्टोरेज उपलब्ध है। ")
                : (freeStGb + " GB storage available. "));
        }
        sb.append(isHindi
            ? ("इंटरनेट " + (online ? "चालू है" : "बंद है") + ", और " + unread + " ज़रूरी नोटिफिकेशन हैं। ")
            : ("Network is " + (online ? "connected" : "offline") + ", with " + unread + " important alert" + (unread == 1 ? "" : "s") + ". "));

        // Proactive Iron Man style warning alerts
        if (tempC >= 40.0) {
            sb.append(isHindi ? "चेतावनी सर: फोन थोड़ा गर्म है, थोड़ी देर भारी ऐप्स बंद रखें।" : "Caution Sir: device temperature is elevated, consider cooling it briefly.");
        } else if (bat >= 0 && bat < 20 && !charging) {
            sb.append(isHindi ? "चेतावनी सर: बैटरी 20% से कम है, चार्जिंग की सलाह है।" : "Caution Sir: power reserves are below 20%, charging recommended.");
        } else if (freeStGb > 0 && freeStGb < 3.0) {
            sb.append(isHindi ? "सूचना सर: स्टोरेज कम है, कुछ स्पेस खाली करना बेहतर रहेगा।" : "Notice Sir: storage reserves are low.");
        } else if ("Overheating".equals(healthLabel)) {
            sb.append(isHindi ? "चेतावनी सर: बैटरी ओवरहीट हो रही है।" : "Warning Sir: battery is reporting overheat status.");
        }
        return sb.toString().trim();
    }

    // Real on-device adaptive behavior & pattern tracker (zero fake emotions, zero background threads)
    private static String getBehaviorTimeSlot() {
        int h = java.util.Calendar.getInstance().get(java.util.Calendar.HOUR_OF_DAY);
        if (h >= 5 && h < 12) return "Morning";
        if (h >= 12 && h < 17) return "Afternoon";
        if (h >= 17 && h < 22) return "Evening";
        return "Night";
    }

    private static String findTopJsonKey(JSONObject obj) {
        String bestKey = "";
        int bestVal = 0;
        if (obj == null) return "";
        java.util.Iterator<String> it = obj.keys();
        while (it.hasNext()) {
            String k = it.next();
            int v = obj.optInt(k, 0);
            if (v > bestVal) {
                bestVal = v;
                bestKey = k;
            }
        }
        return bestKey;
    }

    public static synchronized void recordBehaviorEvent(Context ctx, String category, String target) {
        if (ctx == null || category == null || category.trim().isEmpty()) return;
        try {
            SharedPreferences p = ctx.getSharedPreferences("jarvis_behavior", Context.MODE_PRIVATE);
            int total = p.getInt("total_events", 0) + 1;
            JSONObject cats = new JSONObject(p.getString("cats_json", "{}"));
            JSONObject slots = new JSONObject(p.getString("slots_json", "{}"));
            JSONObject apps = new JSONObject(p.getString("apps_json", "{}"));
            JSONObject contacts = new JSONObject(p.getString("contacts_json", "{}"));

            String catKey = category.trim().toLowerCase(Locale.ROOT);
            cats.put(catKey, cats.optInt(catKey, 0) + 1);
            String slot = getBehaviorTimeSlot();
            slots.put(slot, slots.optInt(slot, 0) + 1);

            String cleanTarget = target == null ? "" : target.trim().replaceAll("\\\\s+", " ");
            if (cleanTarget.length() > 36) cleanTarget = cleanTarget.substring(0, 36);
            if (!cleanTarget.isEmpty()) {
                if ("app".equals(catKey) && apps.length() < 30) {
                    apps.put(cleanTarget, apps.optInt(cleanTarget, 0) + 1);
                } else if (("call".equals(catKey) || "whatsapp".equals(catKey)) && contacts.length() < 30) {
                    contacts.put(cleanTarget, contacts.optInt(cleanTarget, 0) + 1);
                }
            }

            p.edit()
                .putInt("total_events", total)
                .putString("cats_json", cats.toString())
                .putString("slots_json", slots.toString())
                .putString("apps_json", apps.toString())
                .putString("contacts_json", contacts.toString())
                .apply();
        } catch (Throwable ignored) {}
    }

    public static String getBehaviorContextSummary(Context ctx) {
        if (ctx == null) return "";
        try {
            SharedPreferences p = ctx.getSharedPreferences("jarvis_behavior", Context.MODE_PRIVATE);
            int total = p.getInt("total_events", 0);
            if (total <= 0) return "";
            String peak = findTopJsonKey(new JSONObject(p.getString("slots_json", "{}")));
            String topCat = findTopJsonKey(new JSONObject(p.getString("cats_json", "{}")));
            String topApp = findTopJsonKey(new JSONObject(p.getString("apps_json", "{}")));
            String topContact = findTopJsonKey(new JSONObject(p.getString("contacts_json", "{}")));
            StringBuilder sb = new StringBuilder();
            sb.append("analyzedCommands=").append(total);
            if (!peak.isEmpty()) sb.append(" | peakTime=").append(peak);
            if (!topCat.isEmpty()) sb.append(" | topTask=").append(topCat);
            if (!topApp.isEmpty()) sb.append(" | topApp=").append(topApp);
            if (!topContact.isEmpty()) sb.append(" | topContact=").append(topContact);
            return sb.toString();
        } catch (Throwable ignored) {
            return "";
        }
    }

    public static String getBehaviorReport(Context ctx, boolean isHindi) {
        if (ctx == null) return "";
        try {
            SharedPreferences p = ctx.getSharedPreferences("jarvis_behavior", Context.MODE_PRIVATE);
            int total = p.getInt("total_events", 0);
            if (total < 1) {
                return isHindi
                    ? "सर, अभी आपका पैटर्न डेटा इकट्ठा हो रहा है। कुछ कमांड इस्तेमाल करने के बाद मैं आपकी आदतों का सटीक विश्लेषण बता पाऊँगा।"
                    : "Sir, I am still collecting your real usage patterns. After a few commands, I can share an accurate data-driven report.";
            }
            String peak = findTopJsonKey(new JSONObject(p.getString("slots_json", "{}")));
            String topCat = findTopJsonKey(new JSONObject(p.getString("cats_json", "{}")));
            String topApp = findTopJsonKey(new JSONObject(p.getString("apps_json", "{}")));
            String topContact = findTopJsonKey(new JSONObject(p.getString("contacts_json", "{}")));
            if (isHindi) {
                String peakHi = "Morning".equals(peak) ? "सुबह" : "Afternoon".equals(peak) ? "दोपहर" : "Evening".equals(peak) ? "शाम" : "रात";
                StringBuilder sb = new StringBuilder("सर, आपके पिछले " + total + " कमांड के डेटा के अनुसार");
                if (!peak.isEmpty()) sb.append(", आप सबसे ज़्यादा ").append(peakHi).append(" सक्रिय रहते हैं");
                if (!topCat.isEmpty()) sb.append(", मुख्य कार्य ").append(topCat).append(" है");
                if (!topApp.isEmpty()) sb.append(", सबसे ज़्यादा खोला गया ऐप ").append(topApp).append(" है");
                if (!topContact.isEmpty()) sb.append(", और सबसे ज़्यादा संपर्क ").append(topContact).append(" से हुआ है");
                sb.append("।");
                return sb.toString();
            }
            StringBuilder sb = new StringBuilder("Based on " + total + " analyzed commands, Sir");
            if (!peak.isEmpty()) sb.append(", your peak active window is ").append(peak);
            if (!topCat.isEmpty()) sb.append(", top task is ").append(topCat);
            if (!topApp.isEmpty()) sb.append(", most opened app is ").append(topApp);
            if (!topContact.isEmpty()) sb.append(", and most frequent contact is ").append(topContact);
            sb.append(".");
            return sb.toString();
        } catch (Throwable ignored) {
            return isHindi ? "सर, डेटा रिपोर्ट पढ़ने में समस्या आई।" : "Sir, I could not read the behavior report.";
        }
    }

    public static String setRingerMode(Context ctx, String mode) {
        try {
            AudioManager am = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
            if (am == null) return "error:no_audio_manager";
            String m = mode == null ? "normal" : mode.trim().toLowerCase(Locale.US);
            int targetMode = AudioManager.RINGER_MODE_NORMAL;
            if ("vibrate".equals(m) || "vibration".equals(m)) {
                targetMode = AudioManager.RINGER_MODE_VIBRATE;
            } else if ("silent".equals(m) || "mute".equals(m) || "dnd".equals(m)) {
                targetMode = AudioManager.RINGER_MODE_SILENT;
            }

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
                boolean dndGranted = nm != null && nm.isNotificationPolicyAccessGranted();
                if (!dndGranted) {
                    try {
                        am.setRingerMode(targetMode);
                        if (am.getRingerMode() == targetMode) {
                            return "ok:" + m;
                        }
                    } catch (SecurityException se) {
                        Intent dndIntent = new Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS);
                        dndIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        ctx.startActivity(dndIntent);
                        return "needs_dnd_permission";
                    }
                }
            }
            am.setRingerMode(targetMode);
            return "ok:" + m;
        } catch (SecurityException se) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                try {
                    Intent dndIntent = new Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS);
                    dndIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    ctx.startActivity(dndIntent);
                } catch (Exception ignored) {
                }
            }
            return "needs_dnd_permission";
        } catch (Exception e) {
            return "error:" + e.getMessage();
        }
    }

    private static void launchSettingsIntentSafe(Context ctx, Intent primary, Intent fallback1, Intent fallback2) {
        new Handler(Looper.getMainLooper()).post(() -> {
            PackageManager pm = ctx.getPackageManager();
            Intent[] candidates = new Intent[]{ primary, fallback1, fallback2, new Intent(Settings.ACTION_SETTINGS) };
            for (Intent candidate : candidates) {
                if (candidate == null) continue;
                try {
                    if (candidate.resolveActivity(pm) != null) {
                        if (launchIntentSafely(ctx, candidate)) {
                            return;
                        }
                    }
                } catch (Exception ignored) {
                }
            }
        });
    }

    public static String controlDeviceSetting(Context ctx, String settingType, String action) {
        try {
            String type = settingType == null ? "settings" : settingType.trim().toLowerCase(Locale.US);
            String act = action == null ? "open" : action.trim().toLowerCase(Locale.US);

            if ("flashlight".equals(type) || "torch".equals(type)) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    CameraManager camMgr = (CameraManager) ctx.getSystemService(Context.CAMERA_SERVICE);
                    if (camMgr != null) {
                        String[] ids = camMgr.getCameraIdList();
                        if (ids.length > 0) {
                            boolean enable = !"off".equals(act);
                            camMgr.setTorchMode(ids[0], enable);
                            return "ok:flashlight_" + (enable ? "on" : "off");
                        }
                    }
                }
                return "error:no_flashlight";
            }

            if ("wifi".equals(type)) {
                WifiManager wm = (WifiManager) ctx.getApplicationContext().getSystemService(Context.WIFI_SERVICE);
                if (wm != null && ("on".equals(act) || "off".equals(act) || "toggle".equals(act))) {
                    try {
                        boolean enable = "toggle".equals(act) ? !wm.isWifiEnabled() : "on".equals(act);
                        boolean switched = wm.setWifiEnabled(enable);
                        if (switched) {
                            return "ok:wifi_" + (enable ? "on" : "off");
                        }
                    } catch (Exception ignored) {
                    }
                }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    launchSettingsIntentSafe(
                        ctx,
                        new Intent(Settings.Panel.ACTION_WIFI),
                        new Intent(Settings.Panel.ACTION_INTERNET_CONNECTIVITY),
                        new Intent(Settings.ACTION_WIFI_SETTINGS)
                    );
                    return "panel:wifi";
                }
                launchSettingsIntentSafe(ctx, new Intent(Settings.ACTION_WIFI_SETTINGS), null, null);
                return "panel:wifi";
            }

            if ("network".equals(type) || "mobile_data".equals(type) || "data".equals(type) || "internet".equals(type)) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    launchSettingsIntentSafe(
                        ctx,
                        new Intent(Settings.Panel.ACTION_INTERNET_CONNECTIVITY),
                        new Intent(Settings.ACTION_WIRELESS_SETTINGS),
                        new Intent(Settings.ACTION_DATA_ROAMING_SETTINGS)
                    );
                    return "panel:network";
                }
                launchSettingsIntentSafe(
                    ctx,
                    new Intent(Settings.ACTION_WIRELESS_SETTINGS),
                    new Intent(Settings.ACTION_DATA_ROAMING_SETTINGS),
                    null
                );
                return "panel:network";
            }

            if ("bluetooth".equals(type)) {
                launchSettingsIntentSafe(ctx, new Intent(Settings.ACTION_BLUETOOTH_SETTINGS), null, null);
                return "panel:bluetooth";
            }

            if ("airplane".equals(type)) {
                launchSettingsIntentSafe(ctx, new Intent(Settings.ACTION_AIRPLANE_MODE_SETTINGS), null, null);
                return "panel:airplane";
            }

            if ("location".equals(type) || "gps".equals(type)) {
                launchSettingsIntentSafe(ctx, new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS), null, null);
                return "panel:location";
            }

            if ("battery".equals(type) || "battery_saver".equals(type) || "power_saving".equals(type)) {
                Intent batIntent = Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP_MR1
                    ? new Intent(Settings.ACTION_BATTERY_SAVER_SETTINGS)
                    : new Intent(Intent.ACTION_POWER_USAGE_SUMMARY);
                launchSettingsIntentSafe(ctx, batIntent, new Intent(Intent.ACTION_POWER_USAGE_SUMMARY), null);
                return "panel:battery";
            }

            if ("hotspot".equals(type)) {
                Intent tether = new Intent();
                tether.setClassName("com.android.settings", "com.android.settings.TetherSettings");
                launchSettingsIntentSafe(ctx, tether, new Intent(Settings.ACTION_WIRELESS_SETTINGS), null);
                return "panel:hotspot";
            }

            if ("auto_rotate".equals(type) || "rotation".equals(type) || "rotate".equals(type)) {
                boolean canWrite = Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.System.canWrite(ctx);
                if (canWrite && ("on".equals(act) || "off".equals(act) || "toggle".equals(act))) {
                    int current = Settings.System.getInt(ctx.getContentResolver(), Settings.System.ACCELEROMETER_ROTATION, 0);
                    int next = "toggle".equals(act) ? (current == 1 ? 0 : 1) : ("on".equals(act) ? 1 : 0);
                    Settings.System.putInt(ctx.getContentResolver(), Settings.System.ACCELEROMETER_ROTATION, next);
                    return "ok:auto_rotate_" + (next == 1 ? "on" : "off");
                }
                launchSettingsIntentSafe(ctx, new Intent(Settings.ACTION_DISPLAY_SETTINGS), null, null);
                return "panel:auto_rotate";
            }

            if ("dnd".equals(type)) {
                Intent dndIntent = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                    ? new Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS)
                    : new Intent(Settings.ACTION_SOUND_SETTINGS);
                launchSettingsIntentSafe(ctx, dndIntent, new Intent(Settings.ACTION_SOUND_SETTINGS), null);
                return "panel:dnd";
            }

            if ("sound".equals(type)) {
                launchSettingsIntentSafe(ctx, new Intent(Settings.ACTION_SOUND_SETTINGS), null, null);
                return "panel:sound";
            }

            if ("display".equals(type) || "brightness".equals(type)) {
                launchSettingsIntentSafe(ctx, new Intent(Settings.ACTION_DISPLAY_SETTINGS), null, null);
                return "panel:display";
            }

            if ("storage".equals(type)) {
                launchSettingsIntentSafe(ctx, new Intent(Settings.ACTION_INTERNAL_STORAGE_SETTINGS), new Intent(Settings.ACTION_MEMORY_CARD_SETTINGS), null);
                return "panel:storage";
            }

            if ("apps_settings".equals(type) || "apps".equals(type)) {
                launchSettingsIntentSafe(ctx, new Intent(Settings.ACTION_APPLICATION_SETTINGS), null, null);
                return "panel:apps_settings";
            }

            if ("security".equals(type) || "privacy".equals(type)) {
                launchSettingsIntentSafe(ctx, new Intent(Settings.ACTION_SECURITY_SETTINGS), new Intent(Settings.ACTION_PRIVACY_SETTINGS), null);
                return "panel:security";
            }

            if ("date_time".equals(type) || "date".equals(type)) {
                launchSettingsIntentSafe(ctx, new Intent(Settings.ACTION_DATE_SETTINGS), null, null);
                return "panel:date_time";
            }

            if ("accessibility".equals(type)) {
                launchSettingsIntentSafe(ctx, new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS), null, null);
                return "panel:accessibility";
            }

            if ("vpn".equals(type)) {
                launchSettingsIntentSafe(ctx, new Intent(Settings.ACTION_VPN_SETTINGS), new Intent(Settings.ACTION_WIRELESS_SETTINGS), null);
                return "panel:vpn";
            }

            if ("nfc".equals(type)) {
                launchSettingsIntentSafe(ctx, new Intent(Settings.ACTION_NFC_SETTINGS), new Intent(Settings.ACTION_WIRELESS_SETTINGS), null);
                return "panel:nfc";
            }

            launchSettingsIntentSafe(ctx, new Intent(Settings.ACTION_SETTINGS), null, null);
            return "panel:settings";
        } catch (Exception e) {
            return "error:" + e.getMessage();
        }
    }

    public static String stripContactHonorifics(String name) {
        if (name == null) return "";
        return name.replaceAll("(?i)\\\\b(bhai|bhaiya|bhaiyya|bhaijaan|bro|ji|sir|madam|didi|yaar)\\\\b", " ")
            .replaceAll("(भाई|भैया|जी|सर|मैडम|दीदी)", " ")
            .replaceAll("\\\\s+", " ")
            .trim();
    }

    public static String lookupRealContactPhone(Context ctx, String contactQuery) {
        if (contactQuery == null || contactQuery.trim().isEmpty()) return "";
        if (ContextCompat.checkSelfPermission(ctx, Manifest.permission.READ_CONTACTS) != PackageManager.PERMISSION_GRANTED) {
            return "";
        }
        String qRaw = contactQuery.trim().toLowerCase(Locale.ROOT);
        String qStripped = stripContactHonorifics(contactQuery).toLowerCase(Locale.ROOT);
        String q = qStripped.isEmpty() ? qRaw : qStripped;
        String qCompact = q.replaceAll("[^a-z0-9\\\\u0900-\\\\u097F]", "");
        String[] qTokens = q.split("\\\\s+");
        boolean wantsMom = qRaw.matches(".*\\\\b(mom|mommy|mama|mummy|mata|mataji|mother|maa|amma|ammi)\\\\b.*")
            || qRaw.contains("मॉम") || qRaw.contains("मम्मी") || qRaw.contains("माँ") || qRaw.contains("मां");
        boolean wantsDad = qRaw.matches(".*\\\\b(dad|daddy|papa|pita|pitaji|father|pa|abba)\\\\b.*")
            || qRaw.contains("पापा") || qRaw.contains("डैड") || qRaw.contains("पिता");

        Cursor cursor = null;
        String bestPhone = "";
        int bestScore = 0;
        try {
            cursor = ctx.getContentResolver().query(
                ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
                new String[]{
                    ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
                    ContactsContract.CommonDataKinds.Phone.NUMBER
                },
                null,
                null,
                ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME + " ASC"
            );
            if (cursor != null) {
                int nameIdx = cursor.getColumnIndex(ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME);
                int numIdx = cursor.getColumnIndex(ContactsContract.CommonDataKinds.Phone.NUMBER);
                while (cursor.moveToNext()) {
                    String name = nameIdx >= 0 ? cursor.getString(nameIdx) : "";
                    String num = numIdx >= 0 ? cursor.getString(numIdx) : "";
                    if (name == null || num == null || name.trim().isEmpty() || num.trim().isEmpty()) continue;
                    String nameLower = name.trim().toLowerCase(Locale.ROOT);
                    String nameStripped = stripContactHonorifics(name).toLowerCase(Locale.ROOT);
                    String nameCompact = nameLower.replaceAll("[^a-z0-9\\\\u0900-\\\\u097F]", "");
                    int score = 0;
                    if (nameLower.equals(qRaw) || nameLower.equals(q) || (!nameStripped.isEmpty() && nameStripped.equals(q))
                        || (!qCompact.isEmpty() && nameCompact.equals(qCompact))) {
                        score = 100;
                    } else if (nameLower.startsWith(q) || (!qCompact.isEmpty() && nameCompact.startsWith(qCompact))) {
                        score = 88;
                    } else if (nameLower.contains(q) || (!qCompact.isEmpty() && nameCompact.contains(qCompact))) {
                        score = 80;
                    } else if (wantsMom && (nameLower.matches(".*\\\\b(mom|mommy|mama|mummy|mata|mataji|mother|maa|amma|ammi)\\\\b.*")
                        || name.contains("मॉम") || name.contains("मम्मी") || name.contains("माँ"))) {
                        score = 92;
                    } else if (wantsDad && (nameLower.matches(".*\\\\b(dad|daddy|papa|pita|pitaji|father|abba)\\\\b.*")
                        || name.contains("पापा") || name.contains("डैड"))) {
                        score = 92;
                    } else {
                        for (String tok : qTokens) {
                            if (tok.length() >= 3 && (nameLower.startsWith(tok) || nameLower.contains(" " + tok) || nameLower.contains(tok))) {
                                score = Math.max(score, nameLower.startsWith(tok) ? 84 : 74);
                            }
                        }
                        if (score == 0 && qCompact.length() >= 3 && nameCompact.length() >= 3) {
                            int shared = 0;
                            int total = Math.max(1, qCompact.length() - 1);
                            for (int i = 0; i < qCompact.length() - 1; i++) {
                                String bi = qCompact.substring(i, i + 2);
                                if (nameCompact.contains(bi)) shared++;
                            }
                            if ((shared * 100) / total >= 70) {
                                score = 72;
                            }
                        }
                    }

                    if (score > bestScore) {
                        bestScore = score;
                        bestPhone = num.replaceAll("[^\\\\d+]", "");
                        if (bestScore >= 100) break;
                    }
                }
            }
        } catch (Exception ignored) {
        } finally {
            if (cursor != null) cursor.close();
        }
        return bestPhone;
    }

    public static String makeDirectCall(Context ctx, String phoneNumber, String contactName) {
        try {
            String clean = phoneNumber == null ? "" : phoneNumber.replaceAll("[^\\\\d+]", "");
            if (clean.isEmpty() && contactName != null && !contactName.trim().isEmpty()) {
                clean = lookupRealContactPhone(ctx, contactName);
            }
            if (clean.isEmpty()) return "no_number";
            final String dialClean = clean;
            final boolean canDirectCall = ContextCompat.checkSelfPermission(ctx, Manifest.permission.CALL_PHONE) == PackageManager.PERMISSION_GRANTED;
            final Runnable placeCall = () -> {
                Uri uri = Uri.parse("tel:" + dialClean);
                Intent intent = new Intent(canDirectCall ? Intent.ACTION_CALL : Intent.ACTION_DIAL, uri);
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_ANIMATION);
                launchIntentSafely(ctx, intent);
                wakeScreenBriefly(ctx, 4500L);
            };
            KeyguardManager km = (KeyguardManager) ctx.getSystemService(Context.KEYGUARD_SERVICE);
            if (!canDirectCall && km != null && km.isKeyguardLocked()) {
                runAfterUnlockOrNow(ctx, placeCall);
            } else {
                placeCall.run();
            }
            return canDirectCall ? "ok:direct_call" : "needs_call_permission";
        } catch (Exception e) {
            return "error:" + e.getMessage();
        }
    }

    public static boolean setBusyCallAutoMode(Context ctx, boolean enabled, String reason) {
        if (ctx == null) return false;
        String cleanReason = reason == null || reason.trim().isEmpty()
            ? "Taking a bath / busy right now"
            : reason.trim();
        ctx.getSharedPreferences("jarvis_prefs", Context.MODE_PRIVATE)
            .edit()
            .putBoolean("busyCallAutoEnabled", enabled)
            .putString("busyCallReason", cleanReason)
            .apply();
        return true;
    }

    public static boolean isBusyCallAutoEnabled(Context ctx) {
        if (ctx == null) return false;
        return ctx.getSharedPreferences("jarvis_prefs", Context.MODE_PRIVATE)
            .getBoolean("busyCallAutoEnabled", false);
    }

    public static String getBusyCallReason(Context ctx) {
        if (ctx == null) return "Taking a bath / busy right now";
        String val = ctx.getSharedPreferences("jarvis_prefs", Context.MODE_PRIVATE)
            .getString("busyCallReason", "Taking a bath / busy right now");
        return val != null && !val.trim().isEmpty() ? val.trim() : "Taking a bath / busy right now";
    }

    public static String resolveCallerDisplayName(Context ctx, String incomingNumber) {
        if (ctx == null || incomingNumber == null || incomingNumber.trim().isEmpty()) {
            return "";
        }
        if (ContextCompat.checkSelfPermission(ctx, Manifest.permission.READ_CONTACTS) != PackageManager.PERMISSION_GRANTED) {
            return "";
        }
        Cursor cursor = null;
        try {
            Uri lookupUri = Uri.withAppendedPath(ContactsContract.PhoneLookup.CONTENT_FILTER_URI, Uri.encode(incomingNumber.trim()));
            cursor = ctx.getContentResolver().query(
                lookupUri,
                new String[]{ ContactsContract.PhoneLookup.DISPLAY_NAME },
                null,
                null,
                null
            );
            if (cursor != null && cursor.moveToFirst()) {
                String name = cursor.getString(0);
                if (name != null && !name.trim().isEmpty()) {
                    return name.trim();
                }
            }
        } catch (Exception ignored) {
        } finally {
            if (cursor != null) cursor.close();
        }
        return "";
    }

    private static volatile int preCallMusicVolume = -1;
    private static volatile int preCallAlarmVolume = -1;

    public static void enableSpeakerForCall(Context ctx) {
        enableSpeakerForCall(ctx, true);
    }

    public static void enableSpeakerForCall(Context ctx, boolean enable) {
        if (ctx == null) return;
        try {
            AudioManager am = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
            if (am == null) return;
            try {
                int curMode = am.getMode();
                if (enable) {
                    if (curMode == AudioManager.MODE_NORMAL) {
                        am.setMode(AudioManager.MODE_IN_COMMUNICATION);
                    }
                    if (am.isMicrophoneMute()) {
                        am.setMicrophoneMute(false);
                    }
                } else {
                    if (curMode != AudioManager.MODE_IN_CALL && curMode != AudioManager.MODE_RINGTONE) {
                        am.setMode(AudioManager.MODE_NORMAL);
                    }
                }
            } catch (Throwable ignored) {
            }
            if (Build.VERSION.SDK_INT >= 31) {
                try {
                    if (enable) {
                        AudioDeviceInfo curComm = am.getCommunicationDevice();
                        if (curComm == null || curComm.getType() != AudioDeviceInfo.TYPE_BUILTIN_SPEAKER) {
                            List<AudioDeviceInfo> devices = am.getAvailableCommunicationDevices();
                            if (devices != null) {
                                for (AudioDeviceInfo dev : devices) {
                                    if (dev != null && dev.getType() == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER) {
                                        am.setCommunicationDevice(dev);
                                        break;
                                    }
                                }
                            }
                        }
                    } else {
                        am.clearCommunicationDevice();
                    }
                } catch (Throwable ignored) {
                }
            }
            try {
                if (am.isSpeakerphoneOn() != enable) {
                    am.setSpeakerphoneOn(enable);
                }
            } catch (Throwable ignored) {
            }
            if (enable) {
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                        try {
                            if (am.isStreamMute(AudioManager.STREAM_MUSIC)) {
                                am.adjustStreamVolume(AudioManager.STREAM_MUSIC, AudioManager.ADJUST_UNMUTE, 0);
                            }
                            if (am.isStreamMute(AudioManager.STREAM_ALARM)) {
                                am.adjustStreamVolume(AudioManager.STREAM_ALARM, AudioManager.ADJUST_UNMUTE, 0);
                            }
                        } catch (Throwable ignored) {
                        }
                    }
                    if (preCallMusicVolume < 0) {
                        preCallMusicVolume = am.getStreamVolume(AudioManager.STREAM_MUSIC);
                    }
                    if (preCallAlarmVolume < 0) {
                        preCallAlarmVolume = am.getStreamVolume(AudioManager.STREAM_ALARM);
                    }
                    int maxAlarm = am.getStreamMaxVolume(AudioManager.STREAM_ALARM);
                    if (maxAlarm > 0) {
                        am.setStreamVolume(AudioManager.STREAM_ALARM, maxAlarm, 0);
                    }
                    int maxMusic = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
                    if (maxMusic > 0) {
                        am.setStreamVolume(AudioManager.STREAM_MUSIC, maxMusic, 0);
                    }
                    int maxVoice = am.getStreamMaxVolume(AudioManager.STREAM_VOICE_CALL);
                    if (maxVoice > 0) {
                        am.setStreamVolume(AudioManager.STREAM_VOICE_CALL, maxVoice, 0);
                    }
                    int maxAccess = am.getStreamMaxVolume(AudioManager.STREAM_ACCESSIBILITY);
                    if (maxAccess > 0) {
                        am.setStreamVolume(AudioManager.STREAM_ACCESSIBILITY, maxAccess, 0);
                    }
                } catch (Throwable ignored) {
                }
                if (!am.isSpeakerphoneOn() && JarvisAccessibilityService.isEnabled(ctx)) {
                    new Handler(Looper.getMainLooper()).postDelayed(() -> {
                        try {
                            AudioManager amCheck = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
                            if (amCheck != null && !amCheck.isSpeakerphoneOn() && JarvisAccessibilityService.isEnabled(ctx)) {
                                JarvisAccessibilityService.armEnsureSpeakerDuringCall();
                            }
                        } catch (Throwable ignored) {
                        }
                    }, 650L);
                }
            } else {
                if (preCallMusicVolume >= 0) {
                    try {
                        am.setStreamVolume(AudioManager.STREAM_MUSIC, preCallMusicVolume, 0);
                    } catch (Throwable ignored) {
                    }
                    preCallMusicVolume = -1;
                }
                if (preCallAlarmVolume >= 0) {
                    try {
                        am.setStreamVolume(AudioManager.STREAM_ALARM, preCallAlarmVolume, 0);
                    } catch (Throwable ignored) {
                    }
                    preCallAlarmVolume = -1;
                }
            }
        } catch (Throwable ignored) {
        }
    }

    public static String answerIncomingCall(Context ctx) {
        return answerIncomingCall(ctx, false);
    }

    public static String answerIncomingCall(Context ctx, boolean enableSpeaker) {
        if (ctx == null) return "error";
        wakeScreenBriefly(ctx, 8000L);
        boolean answered = false;
        boolean hasPerm = Build.VERSION.SDK_INT < Build.VERSION_CODES.O
            || ContextCompat.checkSelfPermission(ctx, Manifest.permission.ANSWER_PHONE_CALLS) == PackageManager.PERMISSION_GRANTED;

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && hasPerm) {
            try {
                TelecomManager tm = (TelecomManager) ctx.getSystemService(Context.TELECOM_SERVICE);
                if (tm != null) {
                    tm.acceptRingingCall();
                    answered = true;
                }
            } catch (Throwable ignored) {
            }
        }

        // Also arm Accessibility Answer-button backup for OEM dialers (MIUI / Samsung)
        boolean a11yReady = JarvisAccessibilityService.isEnabled(ctx);
        if (a11yReady) {
            JarvisAccessibilityService.armAnswerIncomingCall();
        }

        if (enableSpeaker) {
            new Handler(Looper.getMainLooper()).postDelayed(() -> enableSpeakerForCall(ctx, true), 750L);
        }

        if (answered) return "ok:answered";
        if (a11yReady) return "armed_accessibility";
        return hasPerm ? "no_ringing_call" : "needs_answer_permission";
    }

    public static String endActivePhoneCall(Context ctx) {
        if (ctx == null) return "error";
        wakeScreenBriefly(ctx, 7000L);
        boolean ended = false;
        final boolean hasPerm = Build.VERSION.SDK_INT < Build.VERSION_CODES.P
            || ContextCompat.checkSelfPermission(ctx, Manifest.permission.ANSWER_PHONE_CALLS) == PackageManager.PERMISSION_GRANTED;

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P && hasPerm) {
            try {
                TelecomManager tm = (TelecomManager) ctx.getSystemService(Context.TELECOM_SERVICE);
                if (tm != null) {
                    ended = tm.endCall();
                }
            } catch (Throwable ignored) {
            }
        }

        final boolean a11yReady = JarvisAccessibilityService.isEnabled(ctx);
        if (!ended && a11yReady) {
            JarvisAccessibilityService.armEndPhoneCall();
        }

        // Double-verify hangup 550ms later in case Samsung InCallUI ignored the first hangup signal
        new Handler(Looper.getMainLooper()).postDelayed(() -> {
            try {
                boolean stillInCall = false;
                if (ContextCompat.checkSelfPermission(ctx, Manifest.permission.READ_PHONE_STATE) == PackageManager.PERMISSION_GRANTED) {
                    TelephonyManager phoneMgr = (TelephonyManager) ctx.getSystemService(Context.TELEPHONY_SERVICE);
                    if (phoneMgr != null && phoneMgr.getCallState() != TelephonyManager.CALL_STATE_IDLE) {
                        stillInCall = true;
                    }
                }
                if (stillInCall) {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P && hasPerm) {
                        try {
                            TelecomManager tm2 = (TelecomManager) ctx.getSystemService(Context.TELECOM_SERVICE);
                            if (tm2 != null) tm2.endCall();
                        } catch (Throwable ignored) {
                        }
                    }
                    if (JarvisAccessibilityService.isEnabled(ctx)) {
                        JarvisAccessibilityService.armEndPhoneCall();
                    }
                }
            } catch (Throwable ignored) {
            }
        }, 550L);

        if (ended) return "ok:ended";
        if (a11yReady) return "armed_accessibility";
        return hasPerm ? "no_active_call" : "needs_answer_permission";
    }

    public static boolean isPackageInstalled(Context ctx, String pkgName) {
        try {
            ctx.getPackageManager().getPackageInfo(pkgName, 0);
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    public static String sendWhatsAppDirect(Context ctx, String phoneNumber, String message, String contactName) {
        return sendWhatsAppDirect(ctx, phoneNumber, message, contactName, false, false);
    }

    public static String sendWhatsAppDirect(Context ctx, String phoneNumber, String message, String contactName, boolean isAutomatedCallFollowUp) {
        return sendWhatsAppDirect(ctx, phoneNumber, message, contactName, isAutomatedCallFollowUp, false);
    }

    public static String sendWhatsAppDirect(Context ctx, String phoneNumber, String message, String contactName, boolean isAutomatedCallFollowUp, boolean autoRelockAfterSend) {
        try {
            final String safeMsg = (message == null || message.trim().isEmpty()) ? "Hello!" : message.trim();
            final String safeContact = contactName != null ? contactName.trim() : "";
            final String rawHint = phoneNumber == null ? "" : phoneNumber.replaceAll("[^0-9]", "");
            final String dedupSig = (safeContact.toLowerCase(Locale.ROOT) + "|" + rawHint + "|" + safeMsg.toLowerCase(Locale.ROOT));
            long now = System.currentTimeMillis();
            if (dedupSig.equals(lastWaDispatchSig) && (now - lastWaDispatchAtMs) < 7000L) {
                return "deduped";
            }
            lastWaDispatchSig = dedupSig;
            lastWaDispatchAtMs = now;

            wakeScreenBriefly(ctx, 5000L);
            String rawNum = rawHint;
            if (rawNum.isEmpty() && !safeContact.isEmpty()) {
                String resolved = lookupRealContactPhone(ctx, safeContact);
                rawNum = resolved.replaceAll("[^0-9]", "");
            }
            if (rawNum.length() == 10) {
                rawNum = "91" + rawNum;
            } else if (rawNum.length() == 11 && rawNum.startsWith("0")) {
                rawNum = "91" + rawNum.substring(1);
            }

            final String clean = rawNum;
            final boolean isOnlineNow = isNetworkAvailable(ctx);
            final boolean a11yReady = JarvisAccessibilityService.isEnabled(ctx);
            final String waPkg = isPackageInstalled(ctx, "com.whatsapp")
                ? "com.whatsapp"
                : isPackageInstalled(ctx, "com.whatsapp.w4b") ? "com.whatsapp.w4b" : null;
            final String a11yTargetName = !safeContact.isEmpty() ? safeContact : clean;

            if (autoRelockAfterSend && a11yReady) {
                JarvisAccessibilityService.armWhatsAppAutoSend(safeMsg, a11yTargetName, 90000L, true);
            }
            runAfterUnlockOrNow(ctx, () -> {
                if (a11yReady) {
                    JarvisAccessibilityService.armWhatsAppAutoSend(safeMsg, a11yTargetName, isAutomatedCallFollowUp ? 90000L : 32000L, autoRelockAfterSend);
                    if (autoRelockAfterSend) {
                        JarvisFloatingOrb.showSecureTouchShield(ctx, "Sending busy message — Screen touch locked");
                        JarvisAccessibilityService.armHardSecurityRelockTimeout(35000L);
                    }
                }
                boolean launched = false;
                if (!clean.isEmpty() && waPkg != null) {
                    try {
                        String directUri = "whatsapp://send?phone=" + clean + "&text=" + Uri.encode(safeMsg);
                        Intent directIntent = new Intent(Intent.ACTION_VIEW, Uri.parse(directUri));
                        directIntent.setPackage(waPkg);
                        launched = launchIntentSafely(ctx, directIntent);
                    } catch (Exception ignored) {
                    }
                }
                if (!launched && isOnlineNow && !clean.isEmpty()) {
                    String url = "https://wa.me/" + clean + "?text=" + Uri.encode(safeMsg);
                    Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                    if (waPkg != null) {
                        intent.setPackage(waPkg);
                    }
                    launched = launchIntentSafely(ctx, intent);
                }
                if (!launched && waPkg != null) {
                    // Offline or name-only path: use local WhatsApp Contact Picker / Chats list so Accessibility picks contact & queues message offline
                    Intent shareIntent = new Intent(Intent.ACTION_SEND);
                    shareIntent.setType("text/plain");
                    shareIntent.putExtra(Intent.EXTRA_TEXT, safeMsg);
                    shareIntent.setPackage(waPkg);
                    if (!launchIntentSafely(ctx, shareIntent)) {
                        Intent launchWa = ctx.getPackageManager().getLaunchIntentForPackage(waPkg);
                        launchIntentSafely(ctx, launchWa);
                    }
                } else if (!launched && isOnlineNow) {
                    Intent webIntent = new Intent(Intent.ACTION_VIEW, Uri.parse("https://wa.me/?text=" + Uri.encode(safeMsg)));
                    launchIntentSafely(ctx, webIntent);
                }
            }, isAutomatedCallFollowUp, autoRelockAfterSend);
            return a11yReady ? "sent_auto" : "opened_needs_accessibility";
        } catch (Exception e) {
            return "error:" + e.getMessage();
        }
    }

    public static String sendInstagramDirect(Context ctx, String recipientName, String message) {
        try {
            wakeScreenBriefly(ctx, 5000L);
            final String cleanRecipient = recipientName == null ? "" : recipientName.trim();
            final String safeMsg = message == null ? "" : message.trim();
            final boolean a11yReady = JarvisAccessibilityService.isEnabled(ctx);
            runAfterUnlockOrNow(ctx, () -> {
                if (a11yReady && !cleanRecipient.isEmpty()) {
                    JarvisAccessibilityService.armInstagramAutoSend(cleanRecipient, safeMsg);
                }
                PackageManager pm = ctx.getPackageManager();
                Intent launch = pm.getLaunchIntentForPackage("com.instagram.android");
                if (launch != null) {
                    launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                    launchIntentSafely(ctx, launch);
                    return;
                }
                Intent web = new Intent(Intent.ACTION_VIEW, Uri.parse("https://www.instagram.com/direct/inbox/"));
                launchIntentSafely(ctx, web);
            });
            return a11yReady ? "armed_auto" : "opened_needs_accessibility";
        } catch (Exception e) {
            return "error:" + e.getMessage();
        }
    }

    private static void sendMediaKey(AudioManager am, int keyCode) {
        try {
            am.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_DOWN, keyCode));
            am.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_UP, keyCode));
        } catch (Exception ignored) {
        }
    }

    public static boolean pauseActiveMediaSessions(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.LOLLIPOP) return false;
        boolean pausedAny = false;
        try {
            if (!JarvisNotificationListenerService.isPermissionGranted(ctx)) return false;
            MediaSessionManager msm = (MediaSessionManager) ctx.getSystemService(Context.MEDIA_SESSION_SERVICE);
            if (msm == null) return false;
            ComponentName nlComp = new ComponentName(ctx, JarvisNotificationListenerService.class);
            List<MediaController> sessions = msm.getActiveSessions(nlComp);
            if (sessions != null) {
                for (MediaController mc : sessions) {
                    if (mc == null) continue;
                    if (isControllerPlaying(mc)) {
                        try {
                            mc.getTransportControls().pause();
                            pausedAny = true;
                        } catch (Throwable ignored) {}
                    }
                }
            }
        } catch (Throwable ignored) {}
        return pausedAny;
    }

    private static boolean isExternalMusicPlaybackActive(Context ctx) {
        if (JarvisBackgroundService.isTtsSpeaking || (System.currentTimeMillis() - JarvisBackgroundService.lastTtsEndMs < 950L)) {
            return false;
        }
        try {
            AudioManager am = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
            if (am != null && am.isMusicActive()) {
                return true;
            }
        } catch (Throwable ignored) {}
        return false;
    }

    private static boolean isControllerPlaying(MediaController controller) {
        if (controller == null) return false;
        try {
            PlaybackState ps = controller.getPlaybackState();
            if (ps == null) return false;
            int st = ps.getState();
            return st == PlaybackState.STATE_PLAYING
                || st == PlaybackState.STATE_BUFFERING
                || st == PlaybackState.STATE_CONNECTING
                || st == PlaybackState.STATE_SKIPPING_TO_QUEUE_ITEM;
        } catch (Throwable ignored) {
            return false;
        }
    }

    private static boolean tryActiveMediaSessionPlay(Context ctx, String targetPkg, String songQuery) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.LOLLIPOP) return false;
        try {
            if (!JarvisNotificationListenerService.isPermissionGranted(ctx)) return false;
            MediaSessionManager msm = (MediaSessionManager) ctx.getSystemService(Context.MEDIA_SESSION_SERVICE);
            if (msm == null) return false;
            ComponentName nlComp = new ComponentName(ctx, JarvisNotificationListenerService.class);
            List<MediaController> sessions = msm.getActiveSessions(nlComp);
            if (sessions == null || sessions.isEmpty()) return false;
            for (MediaController mc : sessions) {
                if (mc == null) continue;
                if (targetPkg != null && !targetPkg.isEmpty() && !targetPkg.equals(mc.getPackageName())) continue;
                Bundle extras = new Bundle();
                if (songQuery != null && !songQuery.trim().isEmpty()) {
                    String q = songQuery.trim();
                    extras.putString(SearchManager.QUERY, q);
                    extras.putString("android.intent.extra.user_query", q);
                    extras.putString("android.intent.extra.title", q);
                    extras.putString(MediaStore.EXTRA_MEDIA_FOCUS, "vnd.android.cursor.item/*");
                    mc.getTransportControls().playFromSearch(q, extras);
                } else {
                    mc.getTransportControls().play();
                }
                return true;
            }
        } catch (Throwable ignored) {}
        return false;
    }

    private static void tryHeadlessMediaBrowserPlay(Context ctx, String targetPkg, String songQuery, Runnable onSuccess, Runnable onFallback) {
        final Handler mainH = new Handler(Looper.getMainLooper());
        final boolean[] finished = new boolean[]{ false };
        final MediaBrowser[] holder = new MediaBrowser[1];
        final Runnable finishSuccess = () -> {
            if (!finished[0]) {
                finished[0] = true;
                mainH.postDelayed(() -> {
                    try { if (holder[0] != null) holder[0].disconnect(); } catch (Throwable ignored) {}
                }, 3200L);
                if (onSuccess != null) onSuccess.run();
            }
        };
        final Runnable triggerFallback = () -> {
            if (!finished[0]) {
                finished[0] = true;
                try { if (holder[0] != null) holder[0].disconnect(); } catch (Throwable ignored) {}
                if (onFallback != null) onFallback.run();
            }
        };
        try {
            PackageManager pm = ctx.getPackageManager();
            Intent browseIntent = new Intent("android.media.browse.MediaBrowserService");
            browseIntent.setPackage(targetPkg);
            List<ResolveInfo> services = pm.queryIntentServices(browseIntent, 0);
            if (services == null || services.isEmpty() || services.get(0).serviceInfo == null) {
                triggerFallback.run();
                return;
            }
            ComponentName comp = new ComponentName(targetPkg, services.get(0).serviceInfo.name);
            mainH.postDelayed(() -> {
                if (!finished[0]) {
                    triggerFallback.run();
                }
            }, 2200L);

            MediaBrowser.ConnectionCallback connCb = new MediaBrowser.ConnectionCallback() {
                @Override
                public void onConnected() {
                    if (finished[0]) return;
                    try {
                        MediaBrowser mb = holder[0];
                        if (mb == null || !mb.isConnected()) {
                            triggerFallback.run();
                            return;
                        }
                        final MediaController controller = new MediaController(ctx.getApplicationContext(), mb.getSessionToken());
                        final Bundle extras = new Bundle();
                        final String q = songQuery != null ? songQuery.trim() : "";
                        if (!q.isEmpty()) {
                            extras.putString(SearchManager.QUERY, q);
                            extras.putString("android.intent.extra.user_query", q);
                            extras.putString("android.intent.extra.title", q);
                            extras.putString(MediaStore.EXTRA_MEDIA_FOCUS, "vnd.android.cursor.item/*");
                            controller.getTransportControls().playFromSearch(q, extras);
                        } else {
                            controller.getTransportControls().play();
                        }

                        // Verify actual player PlaybackState (never fooled by Jarvis TTS!)
                        mainH.postDelayed(() -> {
                            if (finished[0]) return;
                            if (isControllerPlaying(controller) || isExternalMusicPlaybackActive(ctx)) {
                                finishSuccess.run();
                                return;
                            }
                            if (q.isEmpty()) {
                                try {
                                    controller.getTransportControls().play();
                                } catch (Throwable ignored) {}
                            }
                            mainH.postDelayed(() -> {
                                if (finished[0]) return;
                                if (isControllerPlaying(controller) || isExternalMusicPlaybackActive(ctx)) {
                                    finishSuccess.run();
                                } else {
                                    triggerFallback.run();
                                }
                            }, 850L);
                        }, 900L);
                    } catch (Throwable ignored) {
                        triggerFallback.run();
                    }
                }

                @Override
                public void onConnectionFailed() {
                    triggerFallback.run();
                }

                @Override
                public void onConnectionSuspended() {
                    triggerFallback.run();
                }
            };
            mainH.post(() -> {
                try {
                    holder[0] = new MediaBrowser(ctx.getApplicationContext(), comp, connCb, null);
                    holder[0].connect();
                } catch (Throwable ignored) {
                    triggerFallback.run();
                }
            });
        } catch (Throwable ignored) {
            triggerFallback.run();
        }
    }

    public static String getPreferredMusicApp(Context ctx) {
        if (ctx == null) return "spotify";
        String val = ctx.getSharedPreferences("jarvis_prefs", Context.MODE_PRIVATE).getString("preferredMusicApp", "spotify");
        return (val == null || val.trim().isEmpty()) ? "spotify" : val.trim().toLowerCase(Locale.US);
    }

    public static void setPreferredMusicApp(Context ctx, String appId) {
        if (ctx == null) return;
        String clean = (appId == null || appId.trim().isEmpty()) ? "spotify" : appId.trim().toLowerCase(Locale.US);
        ctx.getSharedPreferences("jarvis_prefs", Context.MODE_PRIVATE).edit().putString("preferredMusicApp", clean).apply();
    }

    public static String checkMusicAppReady(Context ctx, String appId) {
        if (ctx == null) return "not_installed";
        String clean = (appId == null || appId.trim().isEmpty()) ? getPreferredMusicApp(ctx) : appId.trim().toLowerCase(Locale.US);
        String pkg = "ytmusic".equals(clean) ? "com.google.android.apps.youtube.music"
            : "youtube".equals(clean) ? "com.google.android.youtube"
            : "com.spotify.music";
        if (!isPackageInstalled(ctx, pkg)) return "not_installed";
        if ("com.google.android.youtube".equals(pkg)) return "installed_ui_mode";
        try {
            Intent browseIntent = new Intent("android.media.browse.MediaBrowserService");
            browseIntent.setPackage(pkg);
            List<ResolveInfo> services = ctx.getPackageManager().queryIntentServices(browseIntent, 0);
            if (services != null && !services.isEmpty()) {
                return JarvisNotificationListenerService.isPermissionGranted(ctx) ? "headless_ready" : "installed_headless";
            }
        } catch (Throwable ignored) {}
        return "installed_open_to_link";
    }

    public static boolean openMusicAppToConnect(Context ctx, String appId) {
        if (ctx == null) return false;
        String clean = (appId == null || appId.trim().isEmpty()) ? getPreferredMusicApp(ctx) : appId.trim().toLowerCase(Locale.US);
        setPreferredMusicApp(ctx, clean);
        String pkg = "ytmusic".equals(clean) ? "com.google.android.apps.youtube.music"
            : "youtube".equals(clean) ? "com.google.android.youtube"
            : "com.spotify.music";
        try {
            Intent launch = ctx.getPackageManager().getLaunchIntentForPackage(pkg);
            if (launch != null) {
                launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                return launchIntentSafely(ctx, launch);
            }
        } catch (Throwable ignored) {}
        return false;
    }

    public static boolean playMusicOrMedia(Context ctx, String action, String songQuery) {
        try {
            String act = action == null ? "play" : action.trim().toLowerCase(Locale.US);
            final String q = songQuery == null ? "" : songQuery.trim();
            final AudioManager am = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);

            if ("stop".equals(act)) {
                if (am != null) {
                    sendMediaKey(am, KeyEvent.KEYCODE_MEDIA_PAUSE);
                    sendMediaKey(am, KeyEvent.KEYCODE_MEDIA_STOP);
                }
                return true;
            }
            if ("pause".equals(act)) {
                if (am != null) sendMediaKey(am, KeyEvent.KEYCODE_MEDIA_PAUSE);
                return true;
            }
            if ("next".equals(act) || "skip".equals(act)) {
                if (am != null) sendMediaKey(am, KeyEvent.KEYCODE_MEDIA_NEXT);
                return true;
            }
            if ("previous".equals(act)) {
                if (am != null) sendMediaKey(am, KeyEvent.KEYCODE_MEDIA_PREVIOUS);
                return true;
            }

            if (q.isEmpty() && isExternalMusicPlaybackActive(ctx)) {
                return true;
            }

            final String prefMusic = getPreferredMusicApp(ctx);
            final boolean hasSpotify = isPackageInstalled(ctx, "com.spotify.music");
            final boolean hasYtMusic = isPackageInstalled(ctx, "com.google.android.apps.youtube.music");
            final boolean hasYouTube = isPackageInstalled(ctx, "com.google.android.youtube");

            KeyguardManager kmNow = (KeyguardManager) ctx.getSystemService(Context.KEYGUARD_SERVICE);
            PowerManager pmNow = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
            final boolean isLockedNow = (kmNow != null && kmNow.isKeyguardLocked())
                || (pmNow != null && !pmNow.isInteractive());

            // Strict preference order (fixes bug where ytmusic fell back to spotify first!)
            final String[] orderedPkgs = "ytmusic".equals(prefMusic)
                ? new String[]{ "com.google.android.apps.youtube.music", "com.spotify.music", "com.google.android.youtube" }
                : "youtube".equals(prefMusic)
                ? new String[]{ "com.google.android.youtube", "com.google.android.apps.youtube.music", "com.spotify.music" }
                : new String[]{ "com.spotify.music", "com.google.android.apps.youtube.music", "com.google.android.youtube" };

            final Handler mainH = new Handler(Looper.getMainLooper());
            final Runnable uiFallback = () -> {
                // On LOCK SCREEN: NEVER unlock the phone, open Spotify, search, or tap Play UI!
                // Try direct background MediaSession & media key only when locked.
                if (isLockedNow) {
                    if (q.isEmpty()) {
                        for (String pkg : orderedPkgs) {
                            if (isPackageInstalled(ctx, pkg) && tryActiveMediaSessionPlay(ctx, pkg, "")) {
                                return;
                            }
                        }
                        if (am != null) sendMediaKey(am, KeyEvent.KEYCODE_MEDIA_PLAY);
                        return;
                    }
                    // Specific new song requested while locked: try MediaSession playFromSearch on ALL installed music apps first
                    boolean sessionDispatched = false;
                    for (String pkg : orderedPkgs) {
                        if (isPackageInstalled(ctx, pkg) && tryActiveMediaSessionPlay(ctx, pkg, q)) {
                            sessionDispatched = true;
                            break;
                        }
                    }
                    mainH.postDelayed(() -> {
                        if (isExternalMusicPlaybackActive(ctx)) return;
                        // If Spotify/YT Music refuses headless start while locked and user saved PIN + Accessibility, unlock & play seamlessly
                        String savedPin = getDeviceLockPin(ctx);
                        if (savedPin != null && !savedPin.trim().isEmpty() && JarvisAccessibilityService.isEnabled(ctx)) {
                            JarvisAccessibilityService.armPhoneUnlockAndRun(savedPin.trim(), () -> {
                                playMusicOrMedia(ctx, "play", q);
                            });
                            JarvisAccessibilityService.triggerImmediateUnlock();
                            return;
                        }
                        String notice = "Sir, Spotify won't start a brand-new song while locked. Say resume music, or unlock briefly and I'll play " + q + " right away.";
                        JarvisBackgroundService.speakSystemNotice(notice, 1.00f);
                    }, sessionDispatched ? 1300L : 280L);
                    return;
                }

                if (!q.isEmpty()) {
                    for (String pkg : orderedPkgs) {
                        if (!isPackageInstalled(ctx, pkg)) continue;
                        if ("com.spotify.music".equals(pkg)) {
                            JarvisAccessibilityService.armSpotifyAutoPlay(q);
                            boolean openedSpotify = false;
                            try {
                                Intent playIntent = new Intent(MediaStore.INTENT_ACTION_MEDIA_PLAY_FROM_SEARCH);
                                playIntent.setPackage(pkg);
                                playIntent.putExtra(SearchManager.QUERY, q);
                                playIntent.putExtra("android.intent.extra.user_query", q);
                                playIntent.putExtra(MediaStore.EXTRA_MEDIA_FOCUS, "vnd.android.cursor.item/*");
                                openedSpotify = launchIntentSafely(ctx, playIntent);
                            } catch (Exception ignored) {}
                            if (!openedSpotify) {
                                try {
                                    Intent spSearch = new Intent(Intent.ACTION_VIEW, Uri.parse("spotify:search:" + Uri.encode(q)));
                                    spSearch.setPackage(pkg);
                                    openedSpotify = launchIntentSafely(ctx, spSearch);
                                } catch (Exception ignored) {}
                            }
                            if (openedSpotify) {
                                if (am != null) {
                                    mainH.postDelayed(() -> {
                                        if (!isExternalMusicPlaybackActive(ctx)) sendMediaKey(am, KeyEvent.KEYCODE_MEDIA_PLAY);
                                    }, 1600L);
                                    mainH.postDelayed(() -> {
                                        if (!isExternalMusicPlaybackActive(ctx)) sendMediaKey(am, KeyEvent.KEYCODE_MEDIA_PLAY);
                                    }, 3100L);
                                }
                                return;
                            }
                        } else if ("com.google.android.apps.youtube.music".equals(pkg)) {
                            try {
                                Intent playIntent = new Intent(MediaStore.INTENT_ACTION_MEDIA_PLAY_FROM_SEARCH);
                                playIntent.setPackage(pkg);
                                playIntent.putExtra(SearchManager.QUERY, q);
                                playIntent.putExtra("android.intent.extra.user_query", q);
                                playIntent.putExtra(MediaStore.EXTRA_MEDIA_FOCUS, "vnd.android.cursor.item/*");
                                if (launchIntentSafely(ctx, playIntent)) {
                                    if (am != null) {
                                        mainH.postDelayed(() -> {
                                            if (!isExternalMusicPlaybackActive(ctx)) sendMediaKey(am, KeyEvent.KEYCODE_MEDIA_PLAY);
                                        }, 1700L);
                                    }
                                    return;
                                }
                            } catch (Exception ignored) {}
                        } else if ("com.google.android.youtube".equals(pkg)) {
                            JarvisAccessibilityService.armYouTubeAutoPlay(q);
                            searchInApp(ctx, "youtube", q + " song", "https://www.youtube.com/results?search_query=" + Uri.encode(q), true);
                            return;
                        }
                    }
                    searchInApp(ctx, "youtube", q + " song", "https://www.youtube.com/results?search_query=" + Uri.encode(q), true);
                    return;
                }
                if (hasSpotify && "spotify".equals(prefMusic)) {
                    if (am != null) sendMediaKey(am, KeyEvent.KEYCODE_MEDIA_PLAY);
                    Intent spotifyLaunch = ctx.getPackageManager().getLaunchIntentForPackage("com.spotify.music");
                    if (spotifyLaunch != null) launchIntentSafely(ctx, spotifyLaunch);
                    return;
                }
                if (hasYtMusic && "ytmusic".equals(prefMusic)) {
                    if (am != null) sendMediaKey(am, KeyEvent.KEYCODE_MEDIA_PLAY);
                    Intent ytLaunch = ctx.getPackageManager().getLaunchIntentForPackage("com.google.android.apps.youtube.music");
                    if (ytLaunch != null) launchIntentSafely(ctx, ytLaunch);
                    return;
                }
                if (am != null) sendMediaKey(am, KeyEvent.KEYCODE_MEDIA_PLAY);
            };

            // 1. Try active MediaSession first (instant, zero unlock, zero app launch — checks preferred app, then ANY active player!)
            final String primaryPkg = orderedPkgs[0];
            boolean sessionTriggered = isPackageInstalled(ctx, primaryPkg) && tryActiveMediaSessionPlay(ctx, primaryPkg, q);
            if (!sessionTriggered && q.isEmpty()) {
                sessionTriggered = tryActiveMediaSessionPlay(ctx, "", "");
            }
            if (!sessionTriggered && q.isEmpty() && am != null) {
                sendMediaKey(am, KeyEvent.KEYCODE_MEDIA_PLAY);
                sessionTriggered = true;
            }
            if (sessionTriggered) {
                mainH.postDelayed(() -> {
                    if (!isExternalMusicPlaybackActive(ctx)) {
                        if ("com.spotify.music".equals(primaryPkg) || "com.google.android.apps.youtube.music".equals(primaryPkg)) {
                            tryHeadlessMediaBrowserPlay(ctx, primaryPkg, q, null, uiFallback);
                        } else if (hasSpotify) {
                            tryHeadlessMediaBrowserPlay(ctx, "com.spotify.music", q, null, uiFallback);
                        } else if (hasYtMusic) {
                            tryHeadlessMediaBrowserPlay(ctx, "com.google.android.apps.youtube.music", q, null, uiFallback);
                        } else {
                            uiFallback.run();
                        }
                    }
                }, isLockedNow ? 850L : 700L);
                return true;
            }

            // 2. Try headless MediaBrowser (Spotify / YT Music) — plays DIRECTLY in background without opening any screen!
            final String headlessFirst = ("com.spotify.music".equals(primaryPkg) && hasSpotify)
                ? "com.spotify.music"
                : ("com.google.android.apps.youtube.music".equals(primaryPkg) && hasYtMusic)
                ? "com.google.android.apps.youtube.music"
                : (hasSpotify ? "com.spotify.music" : (hasYtMusic ? "com.google.android.apps.youtube.music" : null));
            if (headlessFirst != null) {
                final String headlessSecond = "com.spotify.music".equals(headlessFirst) && hasYtMusic
                    ? "com.google.android.apps.youtube.music"
                    : ("com.google.android.apps.youtube.music".equals(headlessFirst) && hasSpotify ? "com.spotify.music" : null);
                tryHeadlessMediaBrowserPlay(ctx, headlessFirst, q, null, () -> {
                    if (headlessSecond != null) {
                        tryHeadlessMediaBrowserPlay(ctx, headlessSecond, q, null, uiFallback);
                    } else {
                        uiFallback.run();
                    }
                });
                return true;
            }

            uiFallback.run();
            return hasYouTube || hasSpotify || hasYtMusic;
        } catch (Exception e) {
            return false;
        }
    }



    public static boolean searchInApp(Context ctx, String appId, String query, String fallbackUrl) {
        return searchInApp(ctx, appId, query, fallbackUrl, false);
    }

    public static boolean searchInApp(Context ctx, String appId, String query, String fallbackUrl, boolean autoPlay) {
        try {
            String cleanApp = appId == null ? "youtube" : appId.trim().toLowerCase(Locale.US);
            String cleanQuery = query == null ? "" : query.trim();
            if (cleanQuery.isEmpty()) return false;

            if ("youtube".equals(cleanApp) || "yt".equals(cleanApp)) {
                final Runnable launchYt = () -> {
                    if (autoPlay) {
                        JarvisAccessibilityService.armYouTubeAutoPlay(cleanQuery);
                    }
                    try {
                        Intent ytSearch = new Intent(Intent.ACTION_SEARCH);
                        ytSearch.setPackage("com.google.android.youtube");
                        ytSearch.putExtra(SearchManager.QUERY, cleanQuery);
                        ytSearch.putExtra("query", cleanQuery);
                        if (launchIntentSafely(ctx, ytSearch)) return;
                    } catch (Exception ignored) {
                    }
                    try {
                        Intent ytUrl = new Intent(
                            Intent.ACTION_VIEW,
                            Uri.parse("https://www.youtube.com/results?search_query=" + Uri.encode(cleanQuery))
                        );
                        ytUrl.setPackage("com.google.android.youtube");
                        if (launchIntentSafely(ctx, ytUrl)) return;
                    } catch (Exception ignored) {
                    }
                    try {
                        Intent webYt = new Intent(
                            Intent.ACTION_VIEW,
                            Uri.parse("https://www.youtube.com/results?search_query=" + Uri.encode(cleanQuery))
                        );
                        launchIntentSafely(ctx, webYt);
                    } catch (Exception ignored) {
                    }
                };
                if (autoPlay) {
                    runAfterUnlockOrNow(ctx, launchYt);
                } else {
                    launchYt.run();
                }
                return true;
            } else if ("spotify".equals(cleanApp)) {
                JarvisAccessibilityService.armSpotifyAutoPlay(cleanQuery);
                try {
                    Intent spSearch = new Intent(MediaStore.INTENT_ACTION_MEDIA_PLAY_FROM_SEARCH);
                    spSearch.setPackage("com.spotify.music");
                    spSearch.putExtra(SearchManager.QUERY, cleanQuery);
                    spSearch.putExtra("android.intent.extra.user_query", cleanQuery);
                    if (launchIntentSafely(ctx, spSearch)) return true;
                } catch (Exception ignored) {
                }
                try {
                    Intent spUri = new Intent(Intent.ACTION_VIEW, Uri.parse("spotify:search:" + Uri.encode(cleanQuery)));
                    spUri.setPackage("com.spotify.music");
                    if (launchIntentSafely(ctx, spUri)) return true;
                } catch (Exception ignored) {
                }
            } else if ("instagram".equals(cleanApp) || "insta".equals(cleanApp) || "ig".equals(cleanApp)) {
                final String igQuery = cleanQuery;
                runAfterUnlockOrNow(ctx, () -> {
                    JarvisAccessibilityService.armInstagramSearch(igQuery);
                    PackageManager pm = ctx.getPackageManager();
                    Intent launch = pm.getLaunchIntentForPackage("com.instagram.android");
                    if (launch != null && launchIntentSafely(ctx, launch)) {
                        return;
                    }
                    String slug = igQuery.replaceAll("^@", "").replaceAll("\\\\s+", "");
                    Intent web = new Intent(Intent.ACTION_VIEW, Uri.parse("https://www.instagram.com/explore/tags/" + Uri.encode(slug) + "/"));
                    launchIntentSafely(ctx, web);
                });
                return true;
            } else if ("maps".equals(cleanApp) || "googlemaps".equals(cleanApp)) {
                try {
                    Intent mapIntent = new Intent(Intent.ACTION_VIEW, Uri.parse("geo:0,0?q=" + Uri.encode(cleanQuery)));
                    mapIntent.setPackage("com.google.android.apps.maps");
                    if (launchIntentSafely(ctx, mapIntent)) return true;
                } catch (Exception ignored) {
                }
            } else if ("playstore".equals(cleanApp) || "play".equals(cleanApp)) {
                try {
                    Intent marketIntent = new Intent(Intent.ACTION_VIEW, Uri.parse("market://search?q=" + Uri.encode(cleanQuery) + "&c=apps"));
                    marketIntent.setPackage("com.android.vending");
                    if (launchIntentSafely(ctx, marketIntent)) return true;
                } catch (Exception ignored) {
                }
                fallbackUrl = "https://play.google.com/store/search?q=" + Uri.encode(cleanQuery) + "&c=apps";
            } else if ("google".equals(cleanApp) || "chrome".equals(cleanApp) || "browser".equals(cleanApp)) {
                try {
                    Intent gSearch = new Intent(Intent.ACTION_WEB_SEARCH);
                    gSearch.putExtra(SearchManager.QUERY, cleanQuery);
                    if (launchIntentSafely(ctx, gSearch)) return true;
                } catch (Exception ignored) {
                }
                fallbackUrl = "https://www.google.com/search?q=" + Uri.encode(cleanQuery);
            }

            if (fallbackUrl != null && !fallbackUrl.isEmpty()) {
                Intent webIntent = new Intent(Intent.ACTION_VIEW, Uri.parse(fallbackUrl));
                launchIntentSafely(ctx, webIntent);
                return true;
            }
        } catch (Exception ignored) {
        }
        return false;
    }

    public static String cleanAppQueryName(String appQuery) {
        if (appQuery == null) return "";
        String cleaned = appQuery
            .replaceAll("(?i)\\\\b(in\\\\s+the\\\\s+background|in\\\\s+background|on\\\\s+background|background\\\\s+mein|background\\\\s+me|background\\\\s+pe|background|direct|directly|abhi|turant|please|pls|app|application|the|my|ko|karo|kar\\\\s*do|open|bhai|yaar)\\\\b", " ")
            .replaceAll("(बैकग्राउंड\\\\s*में|बैकग्राउंड|डायरेक्ट|अभी|तुरंत|खोलो|करो|कर\\\\s*दो|ऐप|को)", " ")
            .replaceAll("\\\\s+", " ")
            .trim();
        return cleaned;
    }

    private static String[] getKnownAppPackages(String normQuery) {
        if ("youtube".equals(normQuery) || "yt".equals(normQuery)) {
            return new String[]{ "com.google.android.youtube" };
        }
        if ("youtubemusic".equals(normQuery) || "ytmusic".equals(normQuery)) {
            return new String[]{ "com.google.android.apps.youtube.music" };
        }
        if ("whatsapp".equals(normQuery) || "wa".equals(normQuery) || "whatsap".equals(normQuery)) {
            return new String[]{ "com.whatsapp", "com.whatsapp.w4b" };
        }
        if ("instagram".equals(normQuery) || "insta".equals(normQuery) || "ig".equals(normQuery)) {
            return new String[]{ "com.instagram.android" };
        }
        if ("spotify".equals(normQuery)) {
            return new String[]{ "com.spotify.music" };
        }
        if ("chrome".equals(normQuery) || "browser".equals(normQuery)) {
            return new String[]{ "com.android.chrome" };
        }
        if ("google".equals(normQuery)) {
            return new String[]{ "com.google.android.googlequicksearchbox", "com.android.chrome" };
        }
        if ("maps".equals(normQuery) || "googlemaps".equals(normQuery)) {
            return new String[]{ "com.google.android.apps.maps" };
        }
        if ("playstore".equals(normQuery)) {
            return new String[]{ "com.android.vending" };
        }
        if ("gmail".equals(normQuery) || "mail".equals(normQuery) || "email".equals(normQuery)) {
            return new String[]{ "com.google.android.gm" };
        }
        if ("telegram".equals(normQuery) || "tg".equals(normQuery)) {
            return new String[]{ "org.telegram.messenger", "org.telegram.plus" };
        }
        if ("snapchat".equals(normQuery) || "snap".equals(normQuery)) {
            return new String[]{ "com.snapchat.android" };
        }
        if ("facebook".equals(normQuery) || "fb".equals(normQuery)) {
            return new String[]{ "com.facebook.katana", "com.facebook.lite" };
        }
        if ("phonepe".equals(normQuery)) {
            return new String[]{ "com.phonepe.app" };
        }
        if ("paytm".equals(normQuery)) {
            return new String[]{ "net.one97.paytm" };
        }
        if ("gpay".equals(normQuery) || "googlepay".equals(normQuery)) {
            return new String[]{ "com.google.android.apps.nbu.paisa.user" };
        }
        if ("freefire".equals(normQuery) || "freefiremax".equals(normQuery) || "ff".equals(normQuery)) {
            return new String[]{ "com.dts.freefireth", "com.dts.freefiremax" };
        }
        if ("bgmi".equals(normQuery) || "pubg".equals(normQuery)) {
            return new String[]{ "com.pubg.imobile", "com.tencent.ig" };
        }
        if ("truecaller".equals(normQuery)) {
            return new String[]{ "com.truecaller" };
        }
        if ("netflix".equals(normQuery)) {
            return new String[]{ "com.netflix.mediaclient" };
        }
        if ("amazon".equals(normQuery)) {
            return new String[]{ "in.amazon.mShop.android.shopping", "com.amazon.mShop.android.shopping" };
        }
        if ("flipkart".equals(normQuery)) {
            return new String[]{ "com.flipkart.android" };
        }
        if ("photos".equals(normQuery) || "gallery".equals(normQuery)) {
            return new String[]{ "com.sec.android.gallery3d", "com.google.android.apps.photos" };
        }
        if ("camera".equals(normQuery)) {
            return new String[]{ "com.sec.android.app.camera", "com.google.android.GoogleCamera" };
        }
        if ("calculator".equals(normQuery) || "calc".equals(normQuery)) {
            return new String[]{ "com.sec.android.app.popupcalculator", "com.google.android.calculator", "com.android.calculator2" };
        }
        if ("clock".equals(normQuery) || "alarm".equals(normQuery) || "timer".equals(normQuery)) {
            return new String[]{ "com.sec.android.app.clockpackage", "com.google.android.deskclock", "com.android.deskclock" };
        }
        if ("files".equals(normQuery) || "myfiles".equals(normQuery) || "filemanager".equals(normQuery)) {
            return new String[]{ "com.sec.android.app.myfiles", "com.google.android.apps.nbu.files" };
        }
        if ("notes".equals(normQuery) || "samsungnotes".equals(normQuery)) {
            return new String[]{ "com.samsung.android.app.notes", "com.google.android.keep" };
        }
        if ("messages".equals(normQuery) || "sms".equals(normQuery) || "message".equals(normQuery)) {
            return new String[]{ "com.google.android.apps.messaging", "com.samsung.android.messaging" };
        }
        if ("samsunginternet".equals(normQuery) || "internet".equals(normQuery)) {
            return new String[]{ "com.sec.android.app.sbrowser", "com.android.chrome" };
        }
        if ("whatsappbusiness".equals(normQuery) || "w4b".equals(normQuery)) {
            return new String[]{ "com.whatsapp.w4b", "com.whatsapp" };
        }
        if ("calendar".equals(normQuery) || "calender".equals(normQuery)) {
            return new String[]{ "com.samsung.android.calendar", "com.google.android.calendar", "com.android.calendar" };
        }
        if ("dialer".equals(normQuery) || "phone".equals(normQuery) || "call".equals(normQuery) || "contacts".equals(normQuery)) {
            return new String[]{ "com.samsung.android.dialer", "com.google.android.dialer", "com.android.dialer", "com.samsung.android.app.contacts", "com.android.contacts" };
        }
        if ("settings".equals(normQuery) || "setting".equals(normQuery)) {
            return new String[]{ "com.android.settings" };
        }
        return new String[0];
    }

    public static boolean openAppByName(Context ctx, String appQuery, String packageHintsCsv, String fallbackUrl) {
        try {
            wakeScreenBriefly(ctx, 3500L);
            PackageManager pm = ctx.getPackageManager();
            if (packageHintsCsv != null && !packageHintsCsv.trim().isEmpty()) {
                for (String c : packageHintsCsv.split(",")) {
                    String pkg = c != null ? c.trim() : "";
                    if (!pkg.isEmpty()) {
                        Intent li = pm.getLaunchIntentForPackage(pkg);
                        if (li != null && launchIntentSafely(ctx, li)) {
                            return true;
                        }
                    }
                }
            }
            String cleanedQuery = cleanAppQueryName(appQuery);
            String rawQuery = cleanedQuery.toLowerCase(Locale.US);
            String normQuery = rawQuery.replaceAll("[^a-z0-9]", "");
            if ("insta".equals(normQuery) || "ig".equals(normQuery)) normQuery = "instagram";
            else if ("yt".equals(normQuery)) normQuery = "youtube";
            else if ("wa".equals(normQuery)) normQuery = "whatsapp";
            else if ("freefire".equals(normQuery) || "ff".equals(normQuery)) normQuery = "freefire";

            // 1. Fast direct known-package launch
            for (String knownPkg : getKnownAppPackages(normQuery)) {
                Intent li = pm.getLaunchIntentForPackage(knownPkg);
                if (li != null && launchIntentSafely(ctx, li)) {
                    return true;
                }
            }

            if ("camera".equals(normQuery)) {
                Intent cam = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
                if (launchIntentSafely(ctx, cam)) return true;
            }
            if ("settings".equals(normQuery) || "setting".equals(normQuery)) {
                Intent st = new Intent(Settings.ACTION_SETTINGS);
                if (launchIntentSafely(ctx, st)) return true;
            }
            if ("dialer".equals(normQuery) || "phone".equals(normQuery) || "call".equals(normQuery)) {
                Intent dl = new Intent(Intent.ACTION_DIAL);
                if (launchIntentSafely(ctx, dl)) return true;
            }

            // 2. Fuzzy search across all installed launcher apps
            if (!normQuery.isEmpty()) {
                Intent mainIntent = new Intent(Intent.ACTION_MAIN);
                mainIntent.addCategory(Intent.CATEGORY_LAUNCHER);
                List<ResolveInfo> resolved = pm.queryIntentActivities(mainIntent, 0);
                if (resolved != null) {
                    int bestScore = 0;
                    String bestPkg = null;
                    String selfPkg = ctx.getPackageName();
                    for (ResolveInfo info : resolved) {
                        if (info.activityInfo == null) continue;
                        String pkg = info.activityInfo.packageName;
                        if (pkg == null || pkg.isEmpty() || pkg.equals(selfPkg)) continue;
                        CharSequence ls = info.loadLabel(pm);
                        String normLabel = (ls != null ? ls.toString() : "").toLowerCase(Locale.US).replaceAll("[^a-z0-9]", "");
                        int score = 0;
                        if (normLabel.equals(normQuery)) score = 100;
                        else if (normLabel.startsWith(normQuery)) score = 88;
                        else if (normLabel.contains(normQuery)) score = 78;
                        else if (pkg.toLowerCase(Locale.US).contains(normQuery)) score = 62;
                        if (score > bestScore) {
                            bestScore = score;
                            bestPkg = pkg;
                        }
                    }
                    if (bestScore >= 60 && bestPkg != null) {
                        Intent li = pm.getLaunchIntentForPackage(bestPkg);
                        if (li != null && launchIntentSafely(ctx, li)) {
                            return true;
                        }
                    }
                }
            }

            if ("youtube".equals(normQuery)) {
                Intent ytWeb = new Intent(Intent.ACTION_VIEW, Uri.parse("https://www.youtube.com"));
                if (launchIntentSafely(ctx, ytWeb)) return true;
            }

            if (fallbackUrl != null && !fallbackUrl.isEmpty()) {
                Intent bi = new Intent(Intent.ACTION_VIEW, Uri.parse(fallbackUrl));
                return launchIntentSafely(ctx, bi);
            }
        } catch (Exception ignored) {
        }
        return false;
    }

    public static String[] parseInstagramDmCommand(String cmd) {
        String recipient = "";
        String body = "";
        Matcher m1 = Pattern.compile(
            "(?i)(?:to|ko|को)\\\\s+([\\\\p{L}\\\\p{M}][\\\\p{L}\\\\p{M}0-9_. ]{0,35}?)\\\\s+(?:that|saying|ki|की)\\\\s+(.+)$"
        ).matcher(cmd);
        if (m1.find()) {
            recipient = m1.group(1) != null ? m1.group(1).trim() : "";
            body = m1.group(2) != null ? m1.group(2).trim() : "";
        } else {
            Matcher mHindi = Pattern.compile(
                "(?i)^([\\\\p{L}\\\\p{M}][\\\\p{L}\\\\p{M}0-9_. ]{0,30}?)\\\\s+(?:ko|को)\\\\s+(?:instagram|insta|इंस्टाग्राम|इंस्टा)(?:\\\\s+(?:pe|par|per|me|mein|on|पर|में))?\\\\s+(?:message|msg|dm|मैसेज)\\\\s+(?:bhej(?:o)?|send|karo|भेजो|करो)(?:\\\\s+(?:ki|that|saying|की))?\\\\s+(.+)$"
            ).matcher(cmd);
            if (mHindi.find()) {
                recipient = mHindi.group(1) != null ? mHindi.group(1).trim() : "";
                body = mHindi.group(2) != null ? mHindi.group(2).trim() : "";
            } else {
                Matcher m2 = Pattern.compile(
                    "(?i)(?:to|ko|को)\\\\s+([\\\\p{L}\\\\p{M}][\\\\p{L}\\\\p{M}0-9_.]{0,28})\\\\s*(.*)$"
                ).matcher(cmd);
                if (m2.find()) {
                    recipient = m2.group(1) != null ? m2.group(1).trim() : "";
                    body = m2.group(2) != null ? m2.group(2).replaceFirst("^(?i)(?:that|saying|ki|की|on\\\\s+instagram)\\\\s+", "").trim() : "";
                }
            }
        }
        recipient = recipient.replaceAll("(?i)\\\\b(on|via|in|pe|par)\\\\s+(?:instagram|insta).*$", "").trim();
        return new String[]{ recipient, body };
    }

    public static String extractSongQuery(String cmd) {
        String s = cmd.replaceAll("(?i)\\\\b(hey|hay|he|ok|okay|jarvis|play|resume|pause|stop|next|skip|previous|connect|spotify|lock\\\\s*screen|lockscreen|direct|directly|koi\\\\s*bhi|kaun\\\\s*se\\\\s*bhi|kuch|song|songs|music|track|gaana|gana|chalao|chala\\\\s*do|bajao|baja|lagao|sunao|suna\\\\s*do|suna|karo|please)\\\\b", " ")
            .replaceAll("(प्ले\\\\s*सॉन्ग|प्ले|गाना|चलाओ|बजाओ|बजा|लगाओ|सुनाओ|सॉन्ग|म्यूजिक|स्पॉटिफाई|कनेक्ट|करके|लॉक\\\\s*स्क्रीन|डायरेक्ट|कुछ|कोई\\\\s*भी)", " ")
            .replaceAll("\\\\b(?:on\\\\s+spotify|in\\\\s+spotify|pe\\\\s+spotify|on\\\\s+youtube)\\\\b", " ")
            .replaceAll("\\\\s+", " ")
            .trim();
        return s;
    }

    public static String extractPersonName(String cmd) {
        String withoutBody = cmd.replaceAll("(?i)(?:\\\\b(?:that|saying|ki)\\\\b|कि|:).*$", "").trim();
        Matcher mHindi = Pattern.compile(
            "(?i)^([\\\\p{L}\\\\p{M}][\\\\p{L}\\\\p{M}0-9_ ]{0,30}?)\\\\s+(?:ko|को)\\\\b"
        ).matcher(withoutBody);
        if (mHindi.find() && mHindi.group(1) != null) {
            return mHindi.group(1).replaceAll("(?i)\\\\b(direct|directly|please|pls|now|abhi)\\\\b", "").replaceAll("\\\\s+", " ").trim();
        }
        Matcher m = Pattern.compile(
            "(?i)(?:call|dial|ring|whatsapp|send\\\\s+(?:a\\\\s+)?(?:whatsapp\\\\s+)?message\\\\s+to|message\\\\s+to|msg\\\\s+to|text\\\\s+to|कॉल\\\\s*करो|फोन\\\\s*करो|मैसेज\\\\s*भेजो)\\\\s+(?:direct(?:ly)?\\\\s+|to\\\\s+)*([\\\\p{L}\\\\p{M}][\\\\p{L}\\\\p{M}0-9_ ]{0,30}?)(?:\\\\s+(?:that|saying|ki|on|via|ko|को|direct|directly)|$)"
        ).matcher(withoutBody);
        if (m.find() && m.group(1) != null) {
            return m.group(1).replaceAll("(?i)\\\\b(ko|please|pls|now|abhi|direct|directly)\\\\b", "").replaceAll("\\\\s+", " ").trim();
        }
        Matcher mTo = Pattern.compile("(?i)\\\\bto\\\\s+([\\\\p{L}\\\\p{M}][\\\\p{L}\\\\p{M}0-9_ ]{0,30})$").matcher(withoutBody);
        if (mTo.find() && mTo.group(1) != null) {
            return mTo.group(1).replaceAll("(?i)\\\\b(direct|directly|please|pls|now|abhi)\\\\b", "").replaceAll("\\\\s+", " ").trim();
        }
        return "";
    }

    public static String extractMessageBody(String cmd, String person) {
        Matcher m = Pattern.compile("(?i)(?:that|saying|ki|की)\\\\s+(.+)$").matcher(cmd);
        if (m.find() && m.group(1) != null) {
            return m.group(1).trim();
        }
        Matcher mBhejo = Pattern.compile("(?i)(?:bhejo|send|likho|भेजो)\\\\s+(.+)$").matcher(cmd);
        if (mBhejo.find() && mBhejo.group(1) != null) {
            String candidate = mBhejo.group(1).trim();
            if (!candidate.equalsIgnoreCase(person)) {
                return candidate;
            }
        }
        return "";
    }

    public static String extractSearchQuery(String cmd) {
        if (cmd == null) return "";
        String s = cmd
            .replaceAll("(?i)\\\\b(in\\\\s+the\\\\s+background|in\\\\s+background|on\\\\s+background|background\\\\s+mein|background\\\\s+me|background\\\\s+pe|background|the\\\\s+app\\\\s+and|this\\\\s+app\\\\s+and|open\\\\s+the\\\\s+app|open\\\\s+app|please|kindly|search|find|look\\\\s*up|watch|open|launch|chrome|browser|youtube|yt|spotify|instagram|insta|ig|google|on|in|for|and|app|pe|par|mein|karo|kar\\\\s*do)\\\\b", " ")
            .replaceAll("(बैकग्राउंड\\\\s*में|बैकग्राउंड|यूट्यूब|गूगल|स्पॉटिफाई|इंस्टाग्राम|इंस्टा|सर्च|खोजो|ढूंढो|चलाओ|खोलो|करो|कर\\\\s*दो|पर|में)", " ")
            .replaceAll("\\\\s+", " ")
            .trim();
        return s;
    }
}
`;
fs.writeFileSync(commandHelperPath, commandHelperCode);

// 4. Generate JarvisBackgroundService.java: Always-On Background Foreground Service + Wake-Word SpeechRecognizer
const servicePath = path.join(javaDir, 'JarvisBackgroundService.java');
const serviceCode = `package com.jarvis.assistant;

import android.Manifest;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioPlaybackConfiguration;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.media.audiofx.AcousticEchoCanceler;
import android.media.audiofx.AutomaticGainControl;
import android.media.audiofx.NoiseSuppressor;
import android.net.Uri;
import org.json.JSONArray;
import org.json.JSONObject;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.speech.RecognitionListener;
import android.speech.RecognitionService;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import android.telephony.TelephonyManager;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Date;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public class JarvisBackgroundService extends Service {
    public static final String CHANNEL_ID = "jarvis_bg_channel";
    public static final int NOTIFICATION_ID = 4201;
    public static final String ACTION_START_LISTENING = "com.jarvis.assistant.ACTION_START_LISTENING";
    public static final String ACTION_STOP_LISTENING = "com.jarvis.assistant.ACTION_STOP_LISTENING";
    public static final String ACTION_RELOAD_CONFIG = "com.jarvis.assistant.ACTION_RELOAD_CONFIG";
    public static final String ACTION_TTS_STATE = "com.jarvis.assistant.ACTION_TTS_STATE";
    public static final String ACTION_STOP_SPEAKING = "com.jarvis.assistant.ACTION_STOP_SPEAKING";
    public static final String ACTION_APP_PAUSED = "com.jarvis.assistant.ACTION_APP_PAUSED";
    public static final String ACTION_APP_RESUMED = "com.jarvis.assistant.ACTION_APP_RESUMED";
    public static final String ACTION_TOGGLE_ALWAYS_ON = "com.jarvis.assistant.ACTION_TOGGLE_ALWAYS_ON";
    public static final String ACTION_OPEN_COMMAND_WINDOW = "com.jarvis.assistant.ACTION_OPEN_COMMAND_WINDOW";
    public static final String ACTION_CLOSE_COMMAND_WINDOW = "com.jarvis.assistant.ACTION_CLOSE_COMMAND_WINDOW";
    public static final String ACTION_FIRE_REMINDER = "com.jarvis.assistant.ACTION_FIRE_REMINDER";
    public static final String ACTION_TEST_PROACTIVE_COACH = "com.jarvis.assistant.ACTION_TEST_PROACTIVE_COACH";
    public static final String BROADCAST_SPEECH_EVENT = "com.jarvis.assistant.SPEECH_EVENT";
    public static final String EXTRA_WAKE_COMMAND = "jarvis_wake_command";
    public static final String EXTRA_FROM_UI = "fromUi";

    public static volatile boolean isActivityVisible = false;
    public static volatile boolean isTtsSpeaking = false;
    public static volatile boolean isWakePromptSpeaking = false;
    public static volatile long lastTtsEndMs = 0L;
    public static volatile boolean allowBargeInStopDuringTts = false;
    public static volatile String lastSpokenTextLower = "";
    public static volatile boolean isServiceRunning = false;
    public static volatile boolean isVoiceAuthSampling = false;
    private static volatile JarvisBackgroundService activeServiceInstance = null;

    private static final int VAD_SAMPLE_RATE = 16000;
    private PowerManager.WakeLock wakeLock;
    private Handler mainHandler;
    private ExecutorService bgExecutor;
    private SpeechRecognizer speechRecognizer;
    private Intent recognizerIntent;
    private TextToSpeech bgTts;
    private boolean bgTtsReady = false;
    private boolean recognizerActive = false;
    private boolean recognizerStarting = false;
    private long lastStartAttemptMs = 0L;
    private String lastPartialTranscript = "";
    private boolean listeningDesired = true;
    private boolean alwaysOnWakeWord = true;
    private String wakeWord = "jarvis";
    private List<String> wakeAliases = new ArrayList<>();
    private String recognitionLang = "en-US";
    private long lastWakeLaunchMs = 0L;
    private volatile long bgCommandWindowUntil = 0L;
    private volatile long manualWindowUntilMs = 0L;
    private volatile long manualWindowSetAtMs = 0L;
    private volatile long activeSpeechWindowUntilMs = 0L;
    private volatile long vadGateCooldownUntilMs = 0L;
    private int standbyGateFailCount = 0;
    private volatile boolean preferMicSourceInVad = true;
    private volatile long speechRecognizerFailFallbackUntilMs = 0L;
    private volatile boolean useSystemDefaultRecognizer = true;
    private volatile boolean lastWorkingRecognizerWasDefault = true;
    private volatile boolean userExplicitlyStopped = false;
    private volatile long lastStandbyWakeAcquireMs = 0L;
    private volatile boolean preferOfflineSpeech = false;
    private int bgSpeechFailStreak = 0;
    private Runnable mediaCheckDebounceRunnable = null;
    private volatile long lastMediaActiveMs = 0L;
    private static final long MEDIA_IDLE_HYSTERESIS_MS = 2400L;
    private volatile boolean isPhoneCallActive = false;
    private volatile boolean isCallAnnouncementSpeaking = false;
    private String pendingBusyCallMessage = "";
    private long pendingBusyCallTimeMs = 0L;
    private volatile String lastIncomingNumber = "";
    private volatile String lastIncomingCallerName = "";
    private volatile boolean wasBusyCallInProgress = false;
    private volatile boolean wasLockedBeforeBusyCall = false;
    private volatile boolean pendingCallWasAnsweredOffhook = false;
    private volatile boolean activeCallWaDispatched = false;
    private volatile int waRetryCount = 0;
    private volatile long waSentForCallAtMs = 0L;
    private volatile String waSentForCallKey = "";
    private volatile String notifCallerTitle = "";
    private volatile String notifCallerText = "";
    private volatile long notifCallerAtMs = 0L;
    private final Object standbyGateLock = new Object();
    private volatile boolean standbyGateRunning = false;
    private volatile Thread standbyGateThread = null;
    private AudioRecord standbyRecorder = null;
    private volatile boolean mediaPlaybackActive = false;
    private volatile long vadTriggeredAtMs = 0L;
    private volatile boolean vadWakeMatchedInWindow = false;
    private volatile int vadHotRetryCount = 0;
    private volatile long postFalseMediaCooldownUntilMs = 0L;
    private volatile int mediaFalseTriggerLevel = 0;
    private volatile boolean suppressBargeInForMediaLaunch = false;
    private volatile long orbHoldUntilMs = 0L;
    private volatile long lastWakePromptEndMs = 0L;
    private boolean lastForegroundWithMicType = false;
    private AudioFocusRequest bgFocusRequest = null;
    private AudioFocusRequest bgCallFocusRequest = null;
    private final AudioManager.OnAudioFocusChangeListener bgFocusListener = focusChange -> {};
    private Object audioPlaybackCallbackObj = null;
    private BroadcastReceiver screenStateReceiver = null;
    private String lastBgTranscript = "";
    private long lastBgTranscriptMs = 0L;
    private int consecutiveErrors = 0;
    private boolean lastBroadcastListening = false;
    private boolean hasBroadcastInitialState = false;
    private Runnable partialCommitRunnable;
    private Runnable wakeAckRunnable;
    private Runnable pendingRestartRunnable;
    private Runnable restoreBeepVolRunnable;
    private String lastShownOrbText = "";
    private boolean lastShownOrbPulse = false;
    private String lastNotificationText = "";
    private volatile int activeCommandGeneration = 0;
    private boolean serviceAwareOfTts = false;
    private int activeTtsGeneration = 0;
    private int savedSystemStreamVol = -1;
    private int savedMusicStreamVol = -1;
    private int savedNotifStreamVol = -1;
    private boolean adjustedMuteSystem = false;
    private boolean adjustedMuteMusic = false;
    private boolean adjustedMuteNotif = false;
    private boolean mutedSystemForBeep = false;
    private volatile boolean isFollowUpWindow = false;
    private volatile boolean reopenFollowUpAfterTts = false;
    private BroadcastReceiver phoneStateReceiver = null;
    private long lastAutoAnsweredCallMs = 0L;
    private String lastCallState = "";

    private volatile String pendingBgSpeechText = "";
    private volatile float pendingBgSpeechRate = 1.05f;
    private volatile boolean pendingBgSpeechIsWake = false;
    private int pendingBgSpeechRetries = 0;

    private volatile boolean vadMicBlockedBySystem = false;
    private volatile long lastLowBatteryAlertMs = 0L;
    private volatile long lastBatteryCheckMs = 0L;
    private volatile long screenOnAccumulatedMs = 0L;
    private volatile long screenSessionResumedAtMs = 0L;
    private volatile long lastScreenOffAtMs = 0L;
    private volatile long lastCoachAlertAtMs = 0L;
    private volatile long lastReminderCheckMs = 0L;
    private volatile int nextSuggestionCursor = 0;
    private volatile int callRepeatRemaining = 0;
    private volatile String activeCallBusyScript = "";
    private volatile boolean callAnnouncementFinishedForCall = false;
    private volatile Runnable busyCallHardHangupRunnable = null;
    private volatile boolean pausedExternalMediaForCommand = false;
    private volatile long pausedExternalMediaAtMs = 0L;
    private volatile long wePausedMediaForCommandAtMs = 0L;
    private volatile boolean shouldResumeExternalMediaAfterReply = false;
    private volatile android.media.MediaPlayer activeCloudTtsPlayer = null;
    private volatile String lastUserCommandText = "";
    private volatile String lastAssistantReplyText = "";
    private static volatile Runnable deferredPostUnlockTask = null;

    public static void setDeferredPostUnlockTask(Runnable task) {
        deferredPostUnlockTask = task;
    }

    public static void onIncomingCallNotificationInfo(String title, String text) {
        JarvisBackgroundService svc = activeServiceInstance;
        if (svc == null) return;
        String cleanTitle = title != null ? title.trim() : "";
        String cleanText = text != null ? text.trim() : "";
        if (!cleanTitle.isEmpty() || !cleanText.isEmpty()) {
            svc.notifCallerTitle = cleanTitle;
            svc.notifCallerText = cleanText;
            svc.notifCallerAtMs = System.currentTimeMillis();
            if (!cleanTitle.isEmpty() && !cleanTitle.toLowerCase(Locale.ROOT).matches("^(incoming call|call|phone|ongoing call|calling)$")) {
                if (svc.lastIncomingCallerName.isEmpty()) {
                    svc.lastIncomingCallerName = cleanTitle;
                }
            }
            String merged = cleanTitle + " " + cleanText;
            String digits = merged.replaceAll("[^0-9+]", "");
            if (digits.replaceAll("[^0-9]", "").length() >= 7 && svc.lastIncomingNumber.isEmpty()) {
                svc.lastIncomingNumber = digits;
            }
        }
    }

    public static void notifyActivityPausedFast() {
        isActivityVisible = false;
        JarvisBackgroundService svc = activeServiceInstance;
        if (svc == null || svc.mainHandler == null) return;
        svc.mainHandler.post(() -> {
            if (!isActivityVisible) {
                svc.manualWindowUntilMs = 0L;
                if (!svc.alwaysOnWakeWord && System.currentTimeMillis() >= svc.bgCommandWindowUntil) {
                    svc.activeSpeechWindowUntilMs = 0L;
                }
                svc.syncListeningPipeline();
                svc.promoteForegroundNotification();
            }
        });
    }

    public static void onForegroundPackageChanged(String pkg) {
        JarvisBackgroundService svc = activeServiceInstance;
        if (svc == null || svc.mainHandler == null) return;
        svc.mainHandler.post(() -> {
            if (!isActivityVisible && svc.alwaysOnWakeWord && svc.listeningDesired) {
                svc.syncListeningPipeline();
                svc.promoteForegroundNotification();
            }
        });
    }

    public static void pauseRecognizerForExternalAudio(Context ctx) {
        isVoiceAuthSampling = true;
        JarvisBackgroundService svc = activeServiceInstance;
        if (svc == null || svc.mainHandler == null) return;
        svc.stopStandbyGateSync();
        CountDownLatch latch = new CountDownLatch(1);
        svc.mainHandler.post(() -> {
            try {
                if (svc.pendingRestartRunnable != null) {
                    svc.mainHandler.removeCallbacks(svc.pendingRestartRunnable);
                    svc.pendingRestartRunnable = null;
                }
                svc.pauseRecognizerForTts();
            } finally {
                latch.countDown();
            }
        });
        try {
            latch.await(340L, TimeUnit.MILLISECONDS);
        } catch (InterruptedException ignored) {
        }
    }

    public static void resumeRecognizerAfterExternalAudio(Context ctx) {
        isVoiceAuthSampling = false;
        JarvisBackgroundService svc = activeServiceInstance;
        if (svc != null && svc.mainHandler != null) {
            svc.mainHandler.post(() -> svc.syncListeningPipeline());
        }
    }

    private PowerManager.WakeLock standbyWakeLock;

    private void syncContinuousStandbyWakeLock() {
        try {
            PowerManager pmCheck = (PowerManager) getSystemService(POWER_SERVICE);
            boolean screenInteractive = pmCheck == null || pmCheck.isInteractive();
            double battTemp = JarvisCommandHelper.getBatteryTempCelsius(this);
            int battPct = JarvisCommandHelper.getBatteryPercent(this);
            boolean tooHotOrLow = (battTemp >= 40.5) || (battPct >= 0 && battPct < 15);
            // Hold PARTIAL_WAKE_LOCK ONLY while screen is OFF (when screen is ON Android keeps CPU awake automatically)
            boolean wantHold = isServiceRunning && alwaysOnWakeWord && listeningDesired && hasMicPermission()
                && !screenInteractive && !tooHotOrLow;
            if (wantHold) {
                if (standbyWakeLock == null && pmCheck != null) {
                    standbyWakeLock = pmCheck.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Jarvis::AlwaysOnStandbyCPU");
                    standbyWakeLock.setReferenceCounted(false);
                }
                long nowWake = System.currentTimeMillis();
                if (standbyWakeLock != null && (!standbyWakeLock.isHeld() || (nowWake - lastStandbyWakeAcquireMs) >= 4L * 60L * 1000L)) {
                    // Refreshed 10-min lease keeps screen-OFF Doze sleep wake alive without holding CPU when screen is ON
                    standbyWakeLock.acquire(10L * 60L * 1000L);
                    lastStandbyWakeAcquireMs = nowWake;
                }
            } else if (standbyWakeLock != null && standbyWakeLock.isHeld()) {
                standbyWakeLock.release();
                lastStandbyWakeAcquireMs = 0L;
            }
        } catch (Throwable ignored) {}
    }

    @Override
    public void onCreate() {
        super.onCreate();
        activeServiceInstance = this;
        isServiceRunning = true;
        mainHandler = new Handler(Looper.getMainLooper());
        bgExecutor = Executors.newSingleThreadExecutor();
        createNotificationChannel();
        initBackgroundTts();
        PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
        if (pm != null) {
            wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Jarvis::CoolStandbyLock");
            wakeLock.setReferenceCounted(false);
            standbyWakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Jarvis::AlwaysOnStandbyCPU");
            standbyWakeLock.setReferenceCounted(false);
        }
        loadPrefs();
        syncContinuousStandbyWakeLock();
        registerAudioPlaybackMonitor();
        registerScreenStateReceiver();
        registerPhoneStateReceiver();
        mainHandler.postDelayed(watchdogRunnable, 1400L);
    }

    private void registerAudioPlaybackMonitor() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        try {
            AudioManager am = (AudioManager) getSystemService(AUDIO_SERVICE);
            if (am == null) return;
            AudioManager.AudioPlaybackCallback cb = new AudioManager.AudioPlaybackCallback() {
                @Override
                public void onPlaybackConfigChanged(List<AudioPlaybackConfiguration> configs) {
                    if (mainHandler == null) return;
                    if (mediaCheckDebounceRunnable != null) {
                        mainHandler.removeCallbacks(mediaCheckDebounceRunnable);
                    }
                    long checkNow = System.currentTimeMillis();
                    if ((checkNow - lastStartAttemptMs) < 1100L || isTtsSpeaking || mutedSystemForBeep || isPhoneCallActive) {
                        return;
                    }
                    boolean immediatePlaying = am.isMusicActive();
                    if (immediatePlaying) {
                        lastMediaActiveMs = checkNow;
                        if (!mediaPlaybackActive) {
                            mediaPlaybackActive = true;
                            silenceRecognizerBeep(false);
                            syncListeningPipeline();
                            promoteForegroundNotification();
                        }
                        return;
                    }
                    // Hysteresis prevents stopping Reels/YouTube audio between swipes or brief buffering
                    mediaCheckDebounceRunnable = () -> {
                        mediaCheckDebounceRunnable = null;
                        long now = System.currentTimeMillis();
                        if (isTtsSpeaking || mutedSystemForBeep || isPhoneCallActive) {
                            return;
                        }
                        AudioManager localAm = (AudioManager) getSystemService(AUDIO_SERVICE);
                        boolean stillActive = hasExternalMediaPlaybackActive(localAm);
                        boolean wasMediaActive = mediaPlaybackActive;
                        mediaPlaybackActive = stillActive;
                        if (stillActive) {
                            silenceRecognizerBeep(false);
                            syncListeningPipeline();
                            promoteForegroundNotification();
                        } else if (wasMediaActive) {
                            postFalseMediaCooldownUntilMs = 0L;
                            syncListeningPipeline();
                            promoteForegroundNotification();
                        }
                    };
                    mainHandler.postDelayed(mediaCheckDebounceRunnable, MEDIA_IDLE_HYSTERESIS_MS);
                }
            };
            am.registerAudioPlaybackCallback(cb, mainHandler);
            audioPlaybackCallbackObj = cb;
        } catch (Throwable ignored) {
        }
    }

    private void unregisterAudioPlaybackMonitor() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || audioPlaybackCallbackObj == null) return;
        try {
            AudioManager am = (AudioManager) getSystemService(AUDIO_SERVICE);
            if (am != null && audioPlaybackCallbackObj instanceof AudioManager.AudioPlaybackCallback) {
                am.unregisterAudioPlaybackCallback((AudioManager.AudioPlaybackCallback) audioPlaybackCallbackObj);
            }
        } catch (Throwable ignored) {
        }
        audioPlaybackCallbackObj = null;
    }

    private void registerScreenStateReceiver() {
        try {
            PowerManager pmInit = (PowerManager) getSystemService(POWER_SERVICE);
            if (pmInit != null && pmInit.isInteractive()) {
                screenSessionResumedAtMs = System.currentTimeMillis();
            }
            screenStateReceiver = new BroadcastReceiver() {
                @Override
                public void onReceive(Context context, Intent intent) {
                    if (intent == null || mainHandler == null) return;
                    String act = intent.getAction();
                    long now = System.currentTimeMillis();
                    if (Intent.ACTION_SCREEN_OFF.equals(act)) {
                        if (screenSessionResumedAtMs > 0L && now > screenSessionResumedAtMs) {
                            screenOnAccumulatedMs += (now - screenSessionResumedAtMs);
                            screenSessionResumedAtMs = 0L;
                        }
                        lastScreenOffAtMs = now;
                        mainHandler.post(() -> {
                            // Keep low-power standby wake listening alive even with screen off (Siri-style)
                            if (!alwaysOnWakeWord || !listeningDesired || !hasMicPermission()) {
                                if (!isActivityVisible && !isTtsSpeaking && System.currentTimeMillis() >= bgCommandWindowUntil) {
                                    pauseRecognizerForMedia();
                                }
                            } else {
                                syncContinuousStandbyWakeLock();
                                if (recognizerActive || recognizerStarting) {
                                    pauseRecognizerForMedia();
                                }
                                // Give Samsung MediaTek HAL 280ms to release SpeechRecognizer mic before opening standby AudioRecord
                                vadGateCooldownUntilMs = Math.max(vadGateCooldownUntilMs, System.currentTimeMillis() + 280L);
                                mainHandler.postDelayed(JarvisBackgroundService.this::syncListeningPipeline, 280L);
                            }
                            promoteForegroundNotification();
                        });
                    } else if (Intent.ACTION_SCREEN_ON.equals(act) || Intent.ACTION_USER_PRESENT.equals(act)) {
                        if (lastScreenOffAtMs > 0L && (now - lastScreenOffAtMs) >= 180000L) {
                            // Reset continuous screen-time streak after a genuine 3+ min break
                            screenOnAccumulatedMs = 0L;
                        }
                        if (screenSessionResumedAtMs == 0L) {
                            screenSessionResumedAtMs = now;
                        }
                        mainHandler.post(() -> {
                            if (Intent.ACTION_USER_PRESENT.equals(act)) {
                                vadMicBlockedBySystem = false;
                                standbyGateFailCount = 0;
                                vadGateCooldownUntilMs = 0L;
                                speechRecognizerFailFallbackUntilMs = 0L;
                                Runnable deferred = deferredPostUnlockTask;
                                if (deferred != null) {
                                    deferredPostUnlockTask = null;
                                    mainHandler.postDelayed(deferred, 320L);
                                }
                                mainHandler.postDelayed(JarvisBackgroundService.this::checkMorningBriefingOnUnlock, 1100L);
                                mainHandler.postDelayed(JarvisBackgroundService.this::checkProactiveScreenCoach, 2400L);
                                mainHandler.postDelayed(JarvisBackgroundService.this::announceRecentBusyCallOnWake, 500L);
                            } else {
                                if (!vadMicBlockedBySystem) {
                                    standbyGateFailCount = 0;
                                    vadGateCooldownUntilMs = 0L;
                                    mainHandler.postDelayed(JarvisBackgroundService.this::announceRecentBusyCallOnWake, 450L);
                                }
                                // Real on-device Camera2 Face Unlock on lock screen wake (fast start + immediate greeting!)
                                if (JarvisFaceAuth.hasOwnerFace(JarvisBackgroundService.this)
                                        && JarvisFaceAuth.isFaceWakeUnlockEnabled(JarvisBackgroundService.this)) {
                                    mainHandler.postDelayed(() -> {
                                        try {
                                            android.app.KeyguardManager kmFace = (android.app.KeyguardManager) getSystemService(KEYGUARD_SERVICE);
                                            if (kmFace == null || !kmFace.isKeyguardLocked()) return;
                                            JarvisFaceAuth.tryAutoFaceUnlockAsync(JarvisBackgroundService.this, (matched, score, reason) -> {
                                                if (!matched) return;
                                                String savedPin = JarvisCommandHelper.getDeviceLockPin(JarvisBackgroundService.this);
                                                if (JarvisAccessibilityService.isEnabled(JarvisBackgroundService.this)) {
                                                    JarvisAccessibilityService.armPhoneUnlockAndRun(savedPin != null ? savedPin : "", null);
                                                    JarvisAccessibilityService.triggerImmediateUnlock();
                                                }
                                                try {
                                                    SharedPreferences gPrefs = getSharedPreferences("jarvis_prefs", MODE_PRIVATE);
                                                    long gNow = System.currentTimeMillis();
                                                    long lastG = gPrefs.getLong("lastWelcomeGreetedAtMs", 0L);
                                                    if (lastG == 0L || (gNow - lastG) >= 25000L) {
                                                        gPrefs.edit().putLong("lastWelcomeGreetedAtMs", gNow).apply();
                                                        Calendar calF = Calendar.getInstance();
                                                        int hrF = calF.get(Calendar.HOUR_OF_DAY);
                                                        boolean hiF = recognitionLang != null && recognitionLang.toLowerCase(Locale.ROOT).startsWith("hi");
                                                        String fGreet;
                                                        if (hiF) {
                                                            if (hrF >= 5 && hrF < 12) fGreet = "सुप्रभात सर, वेलकम बैक!";
                                                            else if (hrF >= 12 && hrF < 17) fGreet = "गुड आफ्टरनून सर, वेलकम बैक!";
                                                            else if (hrF >= 17 && hrF < 22) fGreet = "गुड इवनिंग सर, वेलकम बैक!";
                                                            else fGreet = "वेलकम बैक, सर!";
                                                        } else {
                                                            if (hrF >= 5 && hrF < 12) fGreet = "Good morning, Sir. Welcome back!";
                                                            else if (hrF >= 12 && hrF < 17) fGreet = "Good afternoon, Sir. Welcome back!";
                                                            else if (hrF >= 17 && hrF < 22) fGreet = "Good evening, Sir. Welcome back!";
                                                            else fGreet = "Welcome back, Sir!";
                                                        }
                                                        showOrbIfChanged(fGreet, true);
                                                        orbHoldUntilMs = gNow + 4000L;
                                                        speakInBackground(fGreet, 1.15f, false);
                                                    }
                                                } catch (Throwable ignored) {}
                                            });
                                        } catch (Throwable ignored) {}
                                    }, 120L);
                                }
                            }
                            syncContinuousStandbyWakeLock();
                            syncListeningPipeline();
                            promoteForegroundNotification();
                        });
                    }
                }
            };
            IntentFilter filter = new IntentFilter();
            filter.addAction(Intent.ACTION_SCREEN_OFF);
            filter.addAction(Intent.ACTION_SCREEN_ON);
            filter.addAction(Intent.ACTION_USER_PRESENT);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                registerReceiver(screenStateReceiver, filter, Context.RECEIVER_NOT_EXPORTED);
            } else {
                registerReceiver(screenStateReceiver, filter);
            }
        } catch (Throwable ignored) {
        }
    }

    private String buildCallerBusyScript(String callerName, String rawReason) {
        String reason = rawReason != null ? rawReason.trim() : "";
        if (!reason.isEmpty()) {
            // Speak the exact custom message configured by the user in the app
            return reason;
        }
        return "Hello, boss is busy right now. Boss is outside the home.";
    }

    private String resolveRecentIncomingCallNumber(Context ctx) {
        try {
            if (ContextCompat.checkSelfPermission(ctx, Manifest.permission.READ_CALL_LOG) != PackageManager.PERMISSION_GRANTED) {
                return "";
            }
            android.database.Cursor c = ctx.getContentResolver().query(
                android.provider.CallLog.Calls.CONTENT_URI,
                new String[]{ android.provider.CallLog.Calls.NUMBER, android.provider.CallLog.Calls.TYPE, android.provider.CallLog.Calls.DATE },
                null,
                null,
                android.provider.CallLog.Calls.DATE + " DESC"
            );
            if (c != null) {
                try {
                    if (c.moveToFirst()) {
                        long callDate = c.getLong(2);
                        if ((System.currentTimeMillis() - callDate) < 180000L) {
                            String num = c.getString(0);
                            if (num != null && !num.trim().isEmpty()) {
                                return num.trim();
                            }
                        }
                    }
                } finally {
                    c.close();
                }
            }
        } catch (Throwable ignored) {
        }
        return "";
    }

    private void maybeDispatchBusyCallWhatsApp() {
        try {
            if (activeCallWaDispatched || !wasBusyCallInProgress || pendingCallWasAnsweredOffhook) return;
            if (!JarvisCommandHelper.isBusyCallAutoEnabled(this) || !JarvisCommandHelper.isAutoWhatsAppAfterBusyCall(this)) {
                return;
            }
            long now = System.currentTimeMillis();
            String num = lastIncomingNumber != null ? lastIncomingNumber.trim() : "";
            String name = lastIncomingCallerName != null ? lastIncomingCallerName.trim() : "";
            if (num.isEmpty()) {
                num = resolveRecentIncomingCallNumber(this);
                if (!num.isEmpty()) {
                    lastIncomingNumber = num;
                    if (name.isEmpty()) {
                        name = JarvisCommandHelper.resolveCallerDisplayName(this, num);
                        if (name != null) lastIncomingCallerName = name;
                    }
                }
            }
            if (name.isEmpty() && !notifCallerTitle.isEmpty() && (now - notifCallerAtMs) < 35000L) {
                String cleanNt = notifCallerTitle.trim()
                    .replaceFirst("(?i)^(?:incoming|missed|ongoing|voice)?\\\\s*call\\\\s*(?:from)?[:\\\\s-]*", "")
                    .trim();
                if (!cleanNt.isEmpty() && !cleanNt.toLowerCase(Locale.ROOT).matches("^(incoming call|call|phone|ongoing call|calling|missed call)$")) {
                    name = cleanNt;
                }
            }
            if (num.isEmpty()) {
                String mergedNotifDigits = (notifCallerTitle + " " + notifCallerText).replaceAll("[^0-9+]", "");
                if (mergedNotifDigits.replaceAll("[^0-9]", "").length() >= 7) {
                    num = mergedNotifDigits;
                }
            }
            if (num.isEmpty() && name.isEmpty()) {
                // Samsung / Android 14+ sometimes writes the CallLog row 400-1500ms after IDLE broadcast
                if (waRetryCount < 4 && mainHandler != null) {
                    waRetryCount++;
                    mainHandler.postDelayed(() -> {
                        if (!activeCallWaDispatched && wasBusyCallInProgress) {
                            maybeDispatchBusyCallWhatsApp();
                        }
                    }, 450L * waRetryCount);
                }
                return;
            }
            String key = (num + "|" + name).toLowerCase(Locale.ROOT);
            if (key.equals(waSentForCallKey) && (now - waSentForCallAtMs) < 25000L) {
                return;
            }
            // Only re-lock after sending if the phone was ACTUALLY locked before the call came in
            final boolean shouldRelockAfterWa = wasLockedBeforeBusyCall;
            activeCallWaDispatched = true;
            wasBusyCallInProgress = false;
            wasLockedBeforeBusyCall = false;
            waSentForCallKey = key;
            waSentForCallAtMs = now;
            final String targetNum = num;
            final String targetName = name;
            final String waBody = JarvisCommandHelper.getBusyCallWhatsAppMessage(this);
            // Save busy/missed caller log so Jarvis announces it with the glowing Orb when Sir wakes the phone!
            try {
                getSharedPreferences("jarvis_prefs", MODE_PRIVATE).edit()
                    .putString("lastBusyCallerName", targetName == null ? "" : targetName)
                    .putString("lastBusyCallerNumber", targetNum == null ? "" : targetNum)
                    .putLong("lastBusyCallAtMs", now)
                    .putBoolean("lastBusyCallWaSent", true)
                    .putBoolean("lastBusyCallAnnounced", false)
                    .apply();
            } catch (Throwable ignored) {}
            mainHandler.postDelayed(() -> JarvisCommandHelper.sendWhatsAppDirect(JarvisBackgroundService.this, targetNum, waBody, targetName, true, shouldRelockAfterWa), 240L);
        } catch (Throwable ignored) {
        }
    }

    private void announceRecentBusyCallOnWake() {
        try {
            SharedPreferences p = getSharedPreferences("jarvis_prefs", MODE_PRIVATE);
            if (p.getBoolean("lastBusyCallAnnounced", true)) return;
            long callAt = p.getLong("lastBusyCallAtMs", 0L);
            long elapsed = System.currentTimeMillis() - callAt;
            // Ignore calls older than 12 hours or currently sending (<12s ago)
            if (callAt <= 0L || elapsed < 12000L || elapsed > 12L * 3600L * 1000L) return;
            if (isPhoneCallActive || isTtsSpeaking) return;
            String callerName = p.getString("lastBusyCallerName", "").trim();
            String callerNum = p.getString("lastBusyCallerNumber", "").trim();
            String label = !callerName.isEmpty() ? callerName : (!callerNum.isEmpty() ? callerNum : "Unknown caller");
            boolean waSent = p.getBoolean("lastBusyCallWaSent", false);
            p.edit().putBoolean("lastBusyCallAnnounced", true).apply();

            long mins = Math.max(0L, elapsed / 60000L);
            boolean isHindiPref = recognitionLang != null && recognitionLang.toLowerCase(Locale.ROOT).startsWith("hi");
            String agoText;
            if (isHindiPref) {
                if (mins < 1) agoText = "अभी थोड़ी देर पहले";
                else if (mins < 60) agoText = mins + " मिनट पहले";
                else agoText = (mins / 60) + " घंटे पहले";
            } else {
                if (mins < 1) agoText = "just a moment ago";
                else if (mins < 60) agoText = mins + " minute" + (mins == 1 ? "" : "s") + " ago";
                else agoText = (mins / 60) + " hour" + ((mins / 60) == 1 ? "" : "s") + " ago";
            }
            String msg = isHindiPref
                ? ("जी सर, " + agoText + " " + label + " का कॉल आया था।" + (waSent ? " ऑटो व्हाट्सएप मैसेज भेज दिया गया है।" : ""))
                : ("Sir, " + label + " called " + agoText + "." + (waSent ? " Your auto WhatsApp message was sent." : ""));
            showOrbIfChanged(msg, true);
            orbHoldUntilMs = System.currentTimeMillis() + 7500L;
            speakInBackground(msg, 1.18f);
        } catch (Throwable ignored) {}
    }

    private boolean isTelephonyCallActuallyAnswered() {
        if (pendingCallWasAnsweredOffhook || TelephonyManager.EXTRA_STATE_OFFHOOK.equals(lastCallState)) {
            return true;
        }
        try {
            TelephonyManager tm = (TelephonyManager) getSystemService(TELEPHONY_SERVICE);
            if (tm != null && ContextCompat.checkSelfPermission(this, Manifest.permission.READ_PHONE_STATE) == PackageManager.PERMISSION_GRANTED) {
                return tm.getCallState() == TelephonyManager.CALL_STATE_OFFHOOK;
            }
        } catch (Throwable ignored) {
        }
        return false;
    }

    private void completeCallAnnouncementCycle() {
        if (callAnnouncementFinishedForCall) return;
        callAnnouncementFinishedForCall = true;
        isCallAnnouncementSpeaking = false;
        callRepeatRemaining = 0;
        activeCallBusyScript = "";
        if (busyCallHardHangupRunnable != null && mainHandler != null) {
            mainHandler.removeCallbacks(busyCallHardHangupRunnable);
            busyCallHardHangupRunnable = null;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && bgTts != null) {
            try {
                bgTts.setAudioAttributes(new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ASSISTANT)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                    .build());
            } catch (Throwable ignored) {
            }
        }
        final boolean waAutoEnabled = JarvisCommandHelper.isAutoWhatsAppAfterBusyCall(JarvisBackgroundService.this);
        if (isPhoneCallActive && JarvisCommandHelper.isAutoHangupAfterBusyCall(JarvisBackgroundService.this)) {
            mainHandler.postDelayed(() -> {
                if (isPhoneCallActive) {
                    JarvisCommandHelper.endActivePhoneCall(JarvisBackgroundService.this);
                }
                mainHandler.postDelayed(() -> {
                    JarvisCommandHelper.enableSpeakerForCall(JarvisBackgroundService.this, false);
                    if (waAutoEnabled) {
                        maybeDispatchBusyCallWhatsApp();
                    } else if (wasLockedBeforeBusyCall) {
                        wasLockedBeforeBusyCall = false;
                        JarvisAccessibilityService.lockPhoneScreenNow();
                    }
                }, 850L);
            }, 1050L);
        } else {
            JarvisCommandHelper.enableSpeakerForCall(JarvisBackgroundService.this, false);
            mainHandler.postDelayed(() -> {
                if (waAutoEnabled) {
                    maybeDispatchBusyCallWhatsApp();
                } else if (wasLockedBeforeBusyCall) {
                    wasLockedBeforeBusyCall = false;
                    JarvisAccessibilityService.lockPhoneScreenNow();
                }
            }, 650L);
        }
    }

    private void dispatchCallerAnnouncement(String script) {
        if (script == null || script.trim().isEmpty()) return;
        if (!isPhoneCallActive || !isTelephonyCallActuallyAnswered()) {
            // Never speak aloud over the phone while the incoming call is still ringing unanswered
            return;
        }
        if (callAnnouncementFinishedForCall) return;
        activeCallBusyScript = script.trim();
        callRepeatRemaining = 0;
        isCallAnnouncementSpeaking = true;
        reopenFollowUpAfterTts = false;
        isFollowUpWindow = false;
        bgCommandWindowUntil = 0L;
        stopStandbyGateSync();
        pauseRecognizerForMedia();
        JarvisCommandHelper.enableSpeakerForCall(JarvisBackgroundService.this, true);
        if (busyCallHardHangupRunnable != null) {
            mainHandler.removeCallbacks(busyCallHardHangupRunnable);
        }
        long hardHangupMs = Math.max(20000L, activeCallBusyScript.length() * 190L + 6500L);
        busyCallHardHangupRunnable = () -> {
            busyCallHardHangupRunnable = null;
            if (!callAnnouncementFinishedForCall && (wasBusyCallInProgress || isPhoneCallActive)) {
                isTtsSpeaking = false;
                completeCallAnnouncementCycle();
            }
        };
        mainHandler.postDelayed(busyCallHardHangupRunnable, hardHangupMs);
        mainHandler.postDelayed(() -> {
            if (isPhoneCallActive && isCallAnnouncementSpeaking) {
                AudioManager amSpeak = (AudioManager) getSystemService(AUDIO_SERVICE);
                if (amSpeak != null && !amSpeak.isSpeakerphoneOn()) {
                    JarvisCommandHelper.enableSpeakerForCall(JarvisBackgroundService.this, true);
                }
                speakInBackground(activeCallBusyScript, 0.88f, false);
            }
        }, 720L);
    }

    private void registerPhoneStateReceiver() {
        try {
            phoneStateReceiver = new BroadcastReceiver() {
                @Override
                public void onReceive(Context context, Intent intent) {
                    if (intent == null || mainHandler == null) return;
                    if (!TelephonyManager.ACTION_PHONE_STATE_CHANGED.equals(intent.getAction())) return;
                    String state = intent.getStringExtra(TelephonyManager.EXTRA_STATE);
                    if (state == null) return;
                    String incomingNumExtra = intent.getStringExtra(TelephonyManager.EXTRA_INCOMING_NUMBER);
                    if (incomingNumExtra != null && !incomingNumExtra.trim().isEmpty()) {
                        lastIncomingNumber = incomingNumExtra.trim();
                        String resolved = JarvisCommandHelper.resolveCallerDisplayName(JarvisBackgroundService.this, lastIncomingNumber);
                        if (resolved != null && !resolved.isEmpty()) {
                            lastIncomingCallerName = resolved;
                        }
                    }

                    if (TelephonyManager.EXTRA_STATE_IDLE.equals(state)) {
                        boolean hadBusy = wasBusyCallInProgress;
                        boolean wasAnswered = pendingCallWasAnsweredOffhook;
                        lastCallState = TelephonyManager.EXTRA_STATE_IDLE;
                        isPhoneCallActive = false;
                        pendingCallWasAnsweredOffhook = false;
                        isCallAnnouncementSpeaking = false;
                        callAnnouncementFinishedForCall = true;
                        callRepeatRemaining = 0;
                        activeCallBusyScript = "";
                        pendingBusyCallMessage = "";
                        if (busyCallHardHangupRunnable != null) {
                            mainHandler.removeCallbacks(busyCallHardHangupRunnable);
                            busyCallHardHangupRunnable = null;
                        }
                        JarvisCommandHelper.enableSpeakerForCall(JarvisBackgroundService.this, false);
                        if (hadBusy && !wasAnswered && !activeCallWaDispatched && JarvisCommandHelper.isBusyCallAutoEnabled(JarvisBackgroundService.this)) {
                            if (JarvisCommandHelper.isAutoWhatsAppAfterBusyCall(JarvisBackgroundService.this)) {
                                mainHandler.postDelayed(() -> maybeDispatchBusyCallWhatsApp(), 350L);
                            } else if (wasLockedBeforeBusyCall) {
                                wasLockedBeforeBusyCall = false;
                                mainHandler.postDelayed(JarvisAccessibilityService::lockPhoneScreenNow, 380L);
                            }
                        } else if (wasAnswered) {
                            wasBusyCallInProgress = false;
                            wasLockedBeforeBusyCall = false;
                        }
                        mainHandler.postDelayed(() -> {
                            syncListeningPipeline();
                            promoteForegroundNotification();
                        }, 1400L);
                        return;
                    }
                    if (TelephonyManager.EXTRA_STATE_OFFHOOK.equals(state)) {
                        lastCallState = state;
                        isPhoneCallActive = true;
                        pendingCallWasAnsweredOffhook = true;
                        // Call was actually answered by the user -> NEVER send Busy WhatsApp reply when it ends!
                        wasBusyCallInProgress = false;
                        wasLockedBeforeBusyCall = false;
                        callAnnouncementFinishedForCall = true;
                        pendingBusyCallMessage = "";
                        stopStandbyGateSync();
                        pauseRecognizerForMedia();
                        promoteForegroundNotification();
                        return;
                    }
                    if (TelephonyManager.EXTRA_STATE_RINGING.equals(state)) {
                        boolean firstRing = !state.equals(lastCallState);
                        lastCallState = state;
                        isPhoneCallActive = true;
                        pendingCallWasAnsweredOffhook = false;
                        stopStandbyGateSync();
                        pauseRecognizerForMedia();
                        promoteForegroundNotification();
                        long now = System.currentTimeMillis();
                        if (JarvisCommandHelper.isBusyCallAutoEnabled(JarvisBackgroundService.this)) {
                            if (firstRing || (now - lastAutoAnsweredCallMs > 9000L)) {
                                if ((now - lastAutoAnsweredCallMs) <= 9000L) {
                                    return;
                                }
                                // Do NOT auto-answer or speak on call: wait for incoming call to end/miss, then unlock -> send WhatsApp -> relock
                                lastAutoAnsweredCallMs = now;
                                wasBusyCallInProgress = true;
                                try {
                                    android.app.KeyguardManager kmRing = (android.app.KeyguardManager) getSystemService(KEYGUARD_SERVICE);
                                    PowerManager pmRing = (PowerManager) getSystemService(POWER_SERVICE);
                                    wasLockedBeforeBusyCall = (kmRing != null && kmRing.isKeyguardLocked())
                                        || (pmRing != null && !pmRing.isInteractive());
                                } catch (Throwable ignored) {
                                    wasLockedBeforeBusyCall = false;
                                }
                                callAnnouncementFinishedForCall = true;
                                activeCallWaDispatched = false;
                                waRetryCount = 0;
                                pendingBusyCallMessage = "";
                                if (lastIncomingNumber.isEmpty() && (now - notifCallerAtMs) < 12000L) {
                                    String mergedNotif = (notifCallerTitle + " " + notifCallerText).replaceAll("[^0-9+]", "");
                                    if (mergedNotif.replaceAll("[^0-9]", "").length() >= 7) {
                                        lastIncomingNumber = mergedNotif;
                                    }
                                }
                                if (lastIncomingCallerName.isEmpty() && !lastIncomingNumber.isEmpty()) {
                                    lastIncomingCallerName = JarvisCommandHelper.resolveCallerDisplayName(JarvisBackgroundService.this, lastIncomingNumber);
                                }
                                if (lastIncomingCallerName.isEmpty() && !notifCallerTitle.isEmpty() && (now - notifCallerAtMs) < 12000L) {
                                    lastIncomingCallerName = notifCallerTitle;
                                }
                            }
                        }
                    } else {
                        lastCallState = state;
                    }
                }
            };
            IntentFilter filter = new IntentFilter(TelephonyManager.ACTION_PHONE_STATE_CHANGED);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                registerReceiver(phoneStateReceiver, filter, Context.RECEIVER_EXPORTED);
            } else {
                registerReceiver(phoneStateReceiver, filter);
            }
        } catch (Throwable ignored) {
        }
    }

    private void acquireTempWakeLock(long durationMs) {
        if (wakeLock == null) return;
        try {
            wakeLock.acquire(Math.max(2000L, Math.min(18000L, durationMs)));
        } catch (Exception ignored) {
        }
    }

    private void releaseTempWakeLock() {
        if (wakeLock != null && wakeLock.isHeld()) {
            try {
                wakeLock.release();
            } catch (Exception ignored) {
            }
        }
    }

    private void showOrbIfChanged(String text, boolean pulse) {
        if (isActivityVisible) return;
        String t = text != null ? text : "";
        if (!JarvisFloatingOrb.isShown() || !t.equals(lastShownOrbText) || pulse != lastShownOrbPulse) {
            lastShownOrbText = t;
            lastShownOrbPulse = pulse;
            JarvisFloatingOrb.show(this, t, pulse);
        }
    }

    private void hideOrbIfShown() {
        if (!lastShownOrbText.isEmpty() || lastShownOrbPulse) {
            lastShownOrbText = "";
            lastShownOrbPulse = false;
        }
        JarvisFloatingOrb.hideNow();
    }

    public static void ensureBeepStreamRestored() {
        JarvisBackgroundService svc = activeServiceInstance;
        if (svc == null) return;
        try {
            if (Looper.myLooper() == Looper.getMainLooper()) {
                svc.silenceRecognizerBeep(false);
            } else {
                svc.restoreAudioStreamsSync();
                if (svc.mainHandler != null) {
                    svc.mainHandler.post(() -> svc.silenceRecognizerBeep(false));
                }
            }
        } catch (Throwable ignored) {
        }
    }

    private void restoreAudioStreamsSync() {
        try {
            AudioManager am = (AudioManager) getSystemService(AUDIO_SERVICE);
            if (am == null) {
                mutedSystemForBeep = false;
                return;
            }
            if (adjustedMuteSystem && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                try {
                    am.adjustStreamVolume(AudioManager.STREAM_SYSTEM, AudioManager.ADJUST_UNMUTE, 0);
                } catch (Throwable ignored) {
                }
            }
            if (savedSystemStreamVol >= 0) {
                try {
                    am.setStreamVolume(AudioManager.STREAM_SYSTEM, savedSystemStreamVol, 0);
                } catch (Throwable ignored) {
                }
            }
            if (adjustedMuteMusic && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                try {
                    am.adjustStreamVolume(AudioManager.STREAM_MUSIC, AudioManager.ADJUST_UNMUTE, 0);
                } catch (Throwable ignored) {
                }
            }
            if (savedMusicStreamVol >= 0) {
                try {
                    am.setStreamVolume(AudioManager.STREAM_MUSIC, savedMusicStreamVol, 0);
                } catch (Throwable ignored) {
                }
            }
            if (adjustedMuteNotif && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                try {
                    am.adjustStreamVolume(AudioManager.STREAM_NOTIFICATION, AudioManager.ADJUST_UNMUTE, 0);
                } catch (Throwable ignored) {
                }
            }
            if (savedNotifStreamVol >= 0) {
                try {
                    am.setStreamVolume(AudioManager.STREAM_NOTIFICATION, savedNotifStreamVol, 0);
                } catch (Throwable ignored) {
                }
            }
        } catch (Throwable ignored) {
        } finally {
            mutedSystemForBeep = false;
            adjustedMuteSystem = false;
            adjustedMuteMusic = false;
            adjustedMuteNotif = false;
            savedSystemStreamVol = -1;
            savedMusicStreamVol = -1;
            savedNotifStreamVol = -1;
        }
    }

    private void silenceBeepTemporarily(long holdMs) {
        silenceRecognizerBeep(true, holdMs);
    }

    private void silenceRecognizerBeep(boolean mute) {
        silenceRecognizerBeep(mute, 900L);
    }

    private void silenceRecognizerBeep(boolean mute, long holdMs) {
        try {
            AudioManager am = (AudioManager) getSystemService(AUDIO_SERVICE);
            if (am == null) return;
            if (mute) {
                if (hasExternalMediaPlaybackActive(am)) {
                    return;
                }
                if (!mutedSystemForBeep) {
                    int sysVol = am.getStreamVolume(AudioManager.STREAM_SYSTEM);
                    boolean sysAlreadyMuted = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && am.isStreamMute(AudioManager.STREAM_SYSTEM);
                    if (sysVol > 0 || !sysAlreadyMuted) {
                        savedSystemStreamVol = sysVol;
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !sysAlreadyMuted) {
                            try {
                                am.adjustStreamVolume(AudioManager.STREAM_SYSTEM, AudioManager.ADJUST_MUTE, 0);
                                adjustedMuteSystem = true;
                            } catch (Throwable ignored) {
                            }
                        }
                        if (sysVol > 0) {
                            try {
                                am.setStreamVolume(AudioManager.STREAM_SYSTEM, 0, 0);
                            } catch (Throwable ignored) {
                            }
                        }
                    }

                    // Only Xiaomi/Redmi/POCO (MIUI/HyperOS) need STREAM_MUSIC muted to silence recognizer chimes; Samsung One UI uses STREAM_SYSTEM cleanly without audio/volume churn
                    String mfgLower = Build.MANUFACTURER != null ? Build.MANUFACTURER.toLowerCase(Locale.ROOT) : "";
                    boolean needsMusicStreamMute = mfgLower.contains("xiaomi") || mfgLower.contains("redmi") || mfgLower.contains("poco");
                    if (needsMusicStreamMute && !isTtsSpeaking && !isCallAnnouncementSpeaking && !isPhoneCallActive && !hasExternalMediaPlaybackActive(am)) {
                        int musVol = am.getStreamVolume(AudioManager.STREAM_MUSIC);
                        boolean musAlreadyMuted = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && am.isStreamMute(AudioManager.STREAM_MUSIC);
                        if (musVol > 0 || !musAlreadyMuted) {
                            savedMusicStreamVol = musVol;
                            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !musAlreadyMuted) {
                                try {
                                    am.adjustStreamVolume(AudioManager.STREAM_MUSIC, AudioManager.ADJUST_MUTE, 0);
                                    adjustedMuteMusic = true;
                                } catch (Throwable ignored) {
                                }
                            }
                            if (musVol > 0) {
                                try {
                                    am.setStreamVolume(AudioManager.STREAM_MUSIC, 0, 0);
                                } catch (Throwable ignored) {
                                }
                            }
                        }
                    }

                    boolean inIdleDirectWake = !isActivityVisible
                        && System.currentTimeMillis() >= bgCommandWindowUntil
                        && System.currentTimeMillis() >= manualWindowUntilMs
                        && !isTtsSpeaking
                        && !isWakePromptSpeaking;
                    boolean canMuteNotif = !inIdleDirectWake && Build.VERSION.SDK_INT < Build.VERSION_CODES.M;
                    if (!inIdleDirectWake && !canMuteNotif) {
                        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
                        canMuteNotif = nm != null && nm.isNotificationPolicyAccessGranted();
                    }
                    if (canMuteNotif) {
                        int notifVol = am.getStreamVolume(AudioManager.STREAM_NOTIFICATION);
                        boolean notifAlreadyMuted = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && am.isStreamMute(AudioManager.STREAM_NOTIFICATION);
                        if (notifVol > 0 || !notifAlreadyMuted) {
                            savedNotifStreamVol = notifVol;
                            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !notifAlreadyMuted) {
                                try {
                                    am.adjustStreamVolume(AudioManager.STREAM_NOTIFICATION, AudioManager.ADJUST_MUTE, 0);
                                    adjustedMuteNotif = true;
                                } catch (Throwable ignored) {
                                }
                            }
                            if (notifVol > 0) {
                                try {
                                    am.setStreamVolume(AudioManager.STREAM_NOTIFICATION, 0, 0);
                                } catch (Throwable ignored) {
                                }
                            }
                        }
                    }
                    mutedSystemForBeep = true;
                }
                if (restoreBeepVolRunnable != null) {
                    mainHandler.removeCallbacks(restoreBeepVolRunnable);
                }
                restoreBeepVolRunnable = () -> silenceRecognizerBeep(false);
                mainHandler.postDelayed(restoreBeepVolRunnable, Math.max(180L, holdMs));
            } else {
                if (restoreBeepVolRunnable != null && mainHandler != null) {
                    mainHandler.removeCallbacks(restoreBeepVolRunnable);
                    restoreBeepVolRunnable = null;
                }
                restoreAudioStreamsSync();
            }
        } catch (Throwable ignored) {
            restoreAudioStreamsSync();
        }
    }

    private void stopTtsOnlyForNewCommand() {
        activeCommandGeneration++;
        activeTtsGeneration++;
        isTtsSpeaking = false;
        isWakePromptSpeaking = false;
        reopenFollowUpAfterTts = false;
        isFollowUpWindow = false;
        lastTtsEndMs = System.currentTimeMillis();
        allowBargeInStopDuringTts = false;
        serviceAwareOfTts = false;
        lastSpokenTextLower = "";
        if (bgTts != null) {
            try {
                bgTts.stop();
            } catch (Exception ignored) {
            }
        }
        stopCloudTtsPlayer();
        // Pass notifyJs=false so it emits jarvis-native-tts end WITHOUT firing jarvis-barge-stop and closing the active command window
        MainActivity.stopSpeakingFromService(false);
    }

    private void stopCloudTtsPlayer() {
        android.media.MediaPlayer mp = activeCloudTtsPlayer;
        activeCloudTtsPlayer = null;
        if (mp != null) {
            try { if (mp.isPlaying()) mp.stop(); } catch (Throwable ignored) {}
            try { mp.release(); } catch (Throwable ignored) {}
        }
    }

    private void stopAllSpeechAndActions(boolean restartMic, boolean notifyUi) {
        activeCommandGeneration++;
        activeTtsGeneration++;
        isTtsSpeaking = false;
        isWakePromptSpeaking = false;
        reopenFollowUpAfterTts = false;
        isFollowUpWindow = false;
        lastTtsEndMs = System.currentTimeMillis();
        allowBargeInStopDuringTts = false;
        serviceAwareOfTts = false;
        bgCommandWindowUntil = 0L;
        manualWindowUntilMs = 0L;
        activeSpeechWindowUntilMs = 0L;
        lastSpokenTextLower = "";
        lastPartialTranscript = "";
        lastBgTranscript = "";
        if (partialCommitRunnable != null) {
            mainHandler.removeCallbacks(partialCommitRunnable);
            partialCommitRunnable = null;
        }
        if (wakeAckRunnable != null) {
            mainHandler.removeCallbacks(wakeAckRunnable);
            wakeAckRunnable = null;
        }
        if (bgTts != null) {
            try {
                bgTts.stop();
            } catch (Exception ignored) {
            }
        }
        stopCloudTtsPlayer();
        MainActivity.stopSpeakingFromService(false);
        try {
            AudioManager stopAm = (AudioManager) getSystemService(AUDIO_SERVICE);
            if (stopAm != null && stopAm.isMusicActive()) {
                stopAm.dispatchMediaKeyEvent(new android.view.KeyEvent(android.view.KeyEvent.ACTION_DOWN, android.view.KeyEvent.KEYCODE_MEDIA_PAUSE));
                stopAm.dispatchMediaKeyEvent(new android.view.KeyEvent(android.view.KeyEvent.ACTION_UP, android.view.KeyEvent.KEYCODE_MEDIA_PAUSE));
                stopAm.dispatchMediaKeyEvent(new android.view.KeyEvent(android.view.KeyEvent.ACTION_DOWN, android.view.KeyEvent.KEYCODE_MEDIA_STOP));
                stopAm.dispatchMediaKeyEvent(new android.view.KeyEvent(android.view.KeyEvent.ACTION_UP, android.view.KeyEvent.KEYCODE_MEDIA_STOP));
            }
        } catch (Throwable ignored) {
        }
        if (notifyUi) {
            Intent bargeIntent = new Intent(BROADCAST_SPEECH_EVENT);
            bargeIntent.setPackage(getPackageName());
            bargeIntent.putExtra("type", "barge_stop");
            sendBroadcast(bargeIntent);
        }
        JarvisAccessibilityService.cancelPendingActions();
        releaseTempWakeLock();
        hideOrbIfShown();
        updateNotificationText(computeStandbyNotificationLine());
        if (restartMic) {
            syncListeningPipeline();
        }
    }

    private void initBackgroundTts() {
        try {
            bgTts = new TextToSpeech(this, status -> {
                if (status == TextToSpeech.SUCCESS && bgTts != null) {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        bgTts.setAudioAttributes(new AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_ASSISTANT)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                            .build());
                    }
                    int res = bgTts.setLanguage(Locale.forLanguageTag(recognitionLang != null ? recognitionLang : "en-US"));
                    if (res == TextToSpeech.LANG_MISSING_DATA || res == TextToSpeech.LANG_NOT_SUPPORTED) {
                        int usRes = bgTts.setLanguage(Locale.US);
                        if (usRes == TextToSpeech.LANG_MISSING_DATA || usRes == TextToSpeech.LANG_NOT_SUPPORTED) {
                            bgTts.setLanguage(Locale.getDefault());
                        }
                    }
                    bgTts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                        @Override
                        public void onStart(String utteranceId) {
                            isTtsSpeaking = true;
                            boolean wakePrompt = "jarvis-wake-prompt".equals(utteranceId);
                            isWakePromptSpeaking = wakePrompt;
                            boolean allowBarge = !wakePrompt && allowBargeInStopDuringTts;
                            allowBargeInStopDuringTts = allowBarge;
                            silenceRecognizerBeep(false);
                            if (!wakePrompt && !serviceAwareOfTts) {
                                serviceAwareOfTts = true;
                                mainHandler.post(() -> {
                                    pauseRecognizerForTts();
                                    if (allowBarge && shouldListenNow()) {
                                        scheduleRecognizerRestart(520L);
                                    }
                                });
                            }
                        }

                        @Override
                        public void onDone(String utteranceId) {
                            isTtsSpeaking = false;
                            isWakePromptSpeaking = false;
                            if (isCallAnnouncementSpeaking) {
                                if (callRepeatRemaining > 0 && isPhoneCallActive && !activeCallBusyScript.isEmpty()) {
                                    callRepeatRemaining--;
                                    final String repeatMsg = activeCallBusyScript;
                                    mainHandler.postDelayed(() -> {
                                        if (isPhoneCallActive && isCallAnnouncementSpeaking) {
                                            JarvisCommandHelper.enableSpeakerForCall(JarvisBackgroundService.this, true);
                                            speakInBackground(repeatMsg, 0.94f, false);
                                        }
                                    }, 750L);
                                    return;
                                }
                                completeCallAnnouncementCycle();
                            }
                            lastTtsEndMs = System.currentTimeMillis();
                            allowBargeInStopDuringTts = false;
                            serviceAwareOfTts = false;
                            suppressBargeInForMediaLaunch = false;
                            releaseTempWakeLock();
                            boolean isWakeDone = "jarvis-wake-prompt".equals(utteranceId);
                            if (isWakeDone) {
                                lastWakePromptEndMs = lastTtsEndMs;
                            }
                            boolean openFollowUp = !isWakeDone && reopenFollowUpAfterTts && !isActivityVisible && alwaysOnWakeWord && listeningDesired;
                            reopenFollowUpAfterTts = false;
                            boolean onLockScreen = false;
                            try {
                                android.app.KeyguardManager kmOrb = (android.app.KeyguardManager) getSystemService(KEYGUARD_SERVICE);
                                onLockScreen = kmOrb != null && kmOrb.isKeyguardLocked();
                            } catch (Throwable ignored) {
                            }
                            long orbHoldMs = onLockScreen ? 5200L : 2000L;
                            if (isWakeDone) {
                                abandonBgAudioFocus();
                                isFollowUpWindow = false;
                                bgCommandWindowUntil = lastTtsEndMs + 15000L;
                                activeSpeechWindowUntilMs = lastTtsEndMs + 15000L;
                                speechRecognizerFailFallbackUntilMs = 0L;
                                bgSpeechFailStreak = 0;
                            } else if (openFollowUp) {
                                isFollowUpWindow = true;
                                bgCommandWindowUntil = lastTtsEndMs + 6500L;
                                activeSpeechWindowUntilMs = lastTtsEndMs + 6500L;
                                orbHoldUntilMs = Math.max(orbHoldUntilMs, lastTtsEndMs + orbHoldMs);
                            } else {
                                abandonBgAudioFocus();
                                isFollowUpWindow = false;
                                if (manualWindowUntilMs <= lastTtsEndMs && bgCommandWindowUntil <= lastTtsEndMs) {
                                    activeSpeechWindowUntilMs = 0L;
                                }
                            }
                            boolean isHi = recognitionLang != null && recognitionLang.toLowerCase(Locale.ROOT).startsWith("hi");
                            if (isWakeDone) {
                                String orbDoneLabel = isHi ? "सुन रहा हूँ..." : "Listening...";
                                showOrbIfChanged(orbDoneLabel, true);
                            } else if (openFollowUp) {
                                showOrbIfChanged(isHi ? "कोई और सवाल? (5s)..." : "Listening (5s)...", true);
                            } else if (!isActivityVisible) {
                                lastShownOrbText = "";
                                lastShownOrbPulse = false;
                                orbHoldUntilMs = lastTtsEndMs + orbHoldMs;
                                JarvisFloatingOrb.scheduleAutoHide(orbHoldMs);
                            }
                            mainHandler.post(() -> {
                                syncListeningPipeline();
                                if (isWakeDone && shouldListenNow() && !recognizerActive && !recognizerStarting) {
                                    startRecognizerIfNeeded();
                                }
                                if (!isWakeDone && !openFollowUp && shouldResumeExternalMediaAfterReply && pausedExternalMediaForCommand) {
                                    shouldResumeExternalMediaAfterReply = false;
                                    resumePausedExternalMediaIfAny();
                                }
                            });
                        }

                        @Override
                        public void onError(String utteranceId) {
                            isTtsSpeaking = false;
                            isWakePromptSpeaking = false;
                            if (isCallAnnouncementSpeaking) {
                                completeCallAnnouncementCycle();
                            }
                            reopenFollowUpAfterTts = false;
                            isFollowUpWindow = false;
                            lastTtsEndMs = System.currentTimeMillis();
                            allowBargeInStopDuringTts = false;
                            serviceAwareOfTts = false;
                            suppressBargeInForMediaLaunch = false;
                            abandonBgAudioFocus();
                            releaseTempWakeLock();
                            if (manualWindowUntilMs <= lastTtsEndMs && bgCommandWindowUntil <= lastTtsEndMs) {
                                activeSpeechWindowUntilMs = 0L;
                            }
                            if (!isActivityVisible) {
                                lastShownOrbText = "";
                                lastShownOrbPulse = false;
                                boolean onLockScreen = false;
                                try {
                                    android.app.KeyguardManager kmOrb = (android.app.KeyguardManager) getSystemService(KEYGUARD_SERVICE);
                                    onLockScreen = kmOrb != null && kmOrb.isKeyguardLocked();
                                } catch (Throwable ignored) {
                                }
                                long holdMs = onLockScreen ? 5200L : 1400L;
                                orbHoldUntilMs = lastTtsEndMs + holdMs;
                                JarvisFloatingOrb.scheduleAutoHide(holdMs);
                            }
                            mainHandler.post(() -> syncListeningPipeline());
                        }
                    });
                    bgTtsReady = true;
                    String queuedText = pendingBgSpeechText;
                    if (queuedText != null && !queuedText.isEmpty() && mainHandler != null) {
                        float queuedRate = pendingBgSpeechRate;
                        boolean queuedWake = pendingBgSpeechIsWake;
                        pendingBgSpeechText = "";
                        pendingBgSpeechRetries = 0;
                        mainHandler.post(() -> speakInBackground(queuedText, queuedRate, queuedWake));
                    }
                }
            });
        } catch (Exception ignored) {
        }
    }

    private void requestBgAudioFocus() {
        try {
            AudioManager am = (AudioManager) getSystemService(AUDIO_SERVICE);
            if (am == null) return;
            if (isCallAnnouncementSpeaking) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    if (bgCallFocusRequest == null) {
                        bgCallFocusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
                            .setAudioAttributes(new AudioAttributes.Builder()
                                .setUsage(AudioAttributes.USAGE_MEDIA)
                                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                                .build())
                            .setOnAudioFocusChangeListener(bgFocusListener)
                            .build();
                    }
                    am.requestAudioFocus(bgCallFocusRequest);
                } else {
                    am.requestAudioFocus(bgFocusListener, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT);
                }
                return;
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                if (bgFocusRequest == null) {
                    bgFocusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
                        .setAudioAttributes(new AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                            .build())
                        .setOnAudioFocusChangeListener(bgFocusListener)
                        .build();
                }
                am.requestAudioFocus(bgFocusRequest);
            } else {
                am.requestAudioFocus(bgFocusListener, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK);
            }
        } catch (Throwable ignored) {
        }
    }

    private void abandonBgAudioFocus() {
        try {
            AudioManager am = (AudioManager) getSystemService(AUDIO_SERVICE);
            if (am == null) return;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                if (bgCallFocusRequest != null) {
                    am.abandonAudioFocusRequest(bgCallFocusRequest);
                }
                if (bgFocusRequest != null) {
                    am.abandonAudioFocusRequest(bgFocusRequest);
                }
            } else {
                am.abandonAudioFocus(bgFocusListener);
            }
        } catch (Throwable ignored) {
        }
    }

    private void speakInBackground(String text, float rate) {
        speakInBackground(text, rate, false);
    }

    private void speakInBackground(String text, float rate, boolean isWakePrompt) {
        if (text == null || text.trim().isEmpty()) return;
        final String cleanText = text.trim();
        lastSpokenTextLower = cleanText.toLowerCase(Locale.ROOT);
        final boolean suppressBarge = suppressBargeInForMediaLaunch;
        suppressBargeInForMediaLaunch = false;
        orbHoldUntilMs = System.currentTimeMillis() + (isWakePrompt ? 15000L : 20000L);
        if (!isActivityVisible) {
            if (!isWakePrompt) {
                JarvisCommandHelper.wakeScreenBriefly(this, 8000L);
            }
            showOrbIfChanged(isWakePrompt ? "Yes, sir..." : cleanText, true);
        }
        if (!bgTtsReady || bgTts == null) {
            pendingBgSpeechText = cleanText;
            pendingBgSpeechRate = rate;
            pendingBgSpeechIsWake = isWakePrompt;
            if (mainHandler != null && pendingBgSpeechRetries < 6) {
                pendingBgSpeechRetries++;
                mainHandler.postDelayed(() -> {
                    String retryText = pendingBgSpeechText;
                    if (retryText != null && !retryText.isEmpty()) {
                        pendingBgSpeechText = "";
                        speakInBackground(retryText, pendingBgSpeechRate, pendingBgSpeechIsWake);
                    }
                }, 320L);
            }
            return;
        }
        pendingBgSpeechText = "";
        pendingBgSpeechRetries = 0;
        isTtsSpeaking = true;
        isWakePromptSpeaking = isWakePrompt;
        lastTtsEndMs = System.currentTimeMillis();
        acquireTempWakeLock(15000L);
        Runnable speakTask = () -> {
            try {
                silenceRecognizerBeep(false);
                AudioManager am = (AudioManager) getSystemService(AUDIO_SERVICE);
                if (am != null) {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                        try {
                            if (am.isStreamMute(AudioManager.STREAM_MUSIC)) {
                                am.adjustStreamVolume(AudioManager.STREAM_MUSIC, AudioManager.ADJUST_UNMUTE, 0);
                            }
                            if (isCallAnnouncementSpeaking && am.isStreamMute(AudioManager.STREAM_ALARM)) {
                                am.adjustStreamVolume(AudioManager.STREAM_ALARM, AudioManager.ADJUST_UNMUTE, 0);
                            }
                        } catch (Throwable ignored) {
                        }
                    }
                    if (!isCallAnnouncementSpeaking) {
                        try {
                            if (am.getStreamVolume(AudioManager.STREAM_MUSIC) == 0) {
                                int maxMusic = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
                                if (maxMusic > 0) {
                                    am.setStreamVolume(AudioManager.STREAM_MUSIC, Math.max(1, (maxMusic * 55) / 100), 0);
                                }
                            }
                        } catch (Throwable ignored) {
                        }
                    }
                }
                if (isCallAnnouncementSpeaking) {
                    AudioManager amCheck = (AudioManager) getSystemService(AUDIO_SERVICE);
                    if (amCheck != null && !amCheck.isSpeakerphoneOn()) {
                        JarvisCommandHelper.enableSpeakerForCall(JarvisBackgroundService.this, true);
                    }
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        try {
                            bgTts.setAudioAttributes(new AudioAttributes.Builder()
                                .setUsage(AudioAttributes.USAGE_MEDIA)
                                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                                .build());
                        } catch (Throwable ignored) {
                        }
                    }
                    requestBgAudioFocus();
                } else {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        try {
                            bgTts.setAudioAttributes(new AudioAttributes.Builder()
                                .setUsage(AudioAttributes.USAGE_ASSISTANT)
                                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                                .build());
                        } catch (Throwable ignored) {
                        }
                    }
                    requestBgAudioFocus();
                }
                Locale targetLoc = detectTtsLocale(cleanText, recognitionLang);
                int res = bgTts.setLanguage(targetLoc);
                if (res == TextToSpeech.LANG_MISSING_DATA || res == TextToSpeech.LANG_NOT_SUPPORTED) {
                    int usRes = bgTts.setLanguage(Locale.US);
                    if (usRes == TextToSpeech.LANG_MISSING_DATA || usRes == TextToSpeech.LANG_NOT_SUPPORTED) {
                        bgTts.setLanguage(Locale.getDefault());
                    }
                }
                selectBestVoiceForLocale(bgTts, targetLoc);
                boolean isHiLoc = targetLoc != null && "hi".equalsIgnoreCase(targetLoc.getLanguage());
                bgTts.setPitch(isHiLoc ? 1.01f : 1.02f);
                // Calmer, sweeter human speaking pace (never rushed robotic chatter)
                bgTts.setSpeechRate(Math.max(0.88f, Math.min(1.12f, rate)));
                isTtsSpeaking = true;
                isWakePromptSpeaking = isWakePrompt;
                final boolean allowBargeIn = !isWakePrompt && !isCallAnnouncementSpeaking && !suppressBarge && cleanText.length() >= 35;
                allowBargeInStopDuringTts = allowBargeIn;
                serviceAwareOfTts = !isWakePrompt;
                final int myTtsGen = ++activeTtsGeneration;
                if (!isWakePrompt) {
                    pauseRecognizerForTts();
                }
                stopCloudTtsPlayer();
                if (!isWakePrompt && !isCallAnnouncementSpeaking && cleanText.length() <= 300
                        && JarvisCommandHelper.isNetworkAvailable(JarvisBackgroundService.this)
                        && JarvisKnowledgeEngine.isBackendLikelyUp()) {
                    // Try sweet, calm Gemini 3.8 Flash Lite neural voice first (fast timeout + instant local fallback)
                    final String ttsLangTag = targetLoc != null ? targetLoc.toLanguageTag() : "en-IN";
                    final Runnable localFallbackSpeak = () -> {
                        if (myTtsGen != activeTtsGeneration) return;
                        mainHandler.post(() -> speakWithLocalBgTts(cleanText, rate, isWakePrompt, allowBargeIn, myTtsGen));
                    };
                    if (allowBargeIn && shouldListenNow()) {
                        scheduleRecognizerRestart(340L);
                    }
                    bgExecutor.execute(() -> {
                        java.net.HttpURLConnection conn = null;
                        java.io.File wavFile = null;
                        try {
                            java.net.URL url = new java.net.URL(JarvisKnowledgeEngine.getBackendTtsUrl(JarvisBackgroundService.this));
                            conn = (java.net.HttpURLConnection) url.openConnection();
                            conn.setRequestMethod("POST");
                            conn.setConnectTimeout(2000);
                            conn.setReadTimeout(4500);
                            conn.setDoOutput(true);
                            conn.setRequestProperty("Content-Type", "application/json; charset=UTF-8");
                            JSONObject body = new JSONObject();
                            body.put("text", cleanText);
                            body.put("language", ttsLangTag);
                            body.put("voice", "Zephyr");
                            byte[] outB = body.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8);
                            try (java.io.OutputStream os = conn.getOutputStream()) {
                                os.write(outB);
                                os.flush();
                            }
                            int code = conn.getResponseCode();
                            if (code == 404 || code >= 500) {
                                JarvisKnowledgeEngine.markBackendDownBriefly();
                                localFallbackSpeak.run();
                                return;
                            }
                            if (code < 200 || code >= 300) {
                                localFallbackSpeak.run();
                                return;
                            }
                            JarvisKnowledgeEngine.markBackendUp();
                            java.io.BufferedReader br = new java.io.BufferedReader(new java.io.InputStreamReader(conn.getInputStream(), java.nio.charset.StandardCharsets.UTF_8));
                            StringBuilder sb = new StringBuilder();
                            String ln;
                            while ((ln = br.readLine()) != null) sb.append(ln);
                            JSONObject resp = new JSONObject(sb.toString());
                            String b64 = resp.optString("audioBase64", "");
                            if (b64.isEmpty() || myTtsGen != activeTtsGeneration) {
                                if (b64.isEmpty()) localFallbackSpeak.run();
                                return;
                            }
                            byte[] wavBytes = android.util.Base64.decode(b64, android.util.Base64.DEFAULT);
                            wavFile = new java.io.File(getCacheDir(), "jarvis_tts_" + myTtsGen + ".wav");
                            try (java.io.FileOutputStream fos = new java.io.FileOutputStream(wavFile)) {
                                fos.write(wavBytes);
                                fos.flush();
                            }
                            final java.io.File finalWav = wavFile;
                            mainHandler.post(() -> {
                                if (myTtsGen != activeTtsGeneration) {
                                    try { finalWav.delete(); } catch (Throwable ignored) {}
                                    return;
                                }
                                try {
                                    stopCloudTtsPlayer();
                                    android.media.MediaPlayer mp = new android.media.MediaPlayer();
                                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                                        mp.setAudioAttributes(new AudioAttributes.Builder()
                                            .setUsage(AudioAttributes.USAGE_ASSISTANT)
                                            .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                                            .build());
                                    }
                                    mp.setDataSource(finalWav.getAbsolutePath());
                                    mp.setOnCompletionListener(player -> {
                                        try { player.release(); } catch (Throwable ignored) {}
                                        try { finalWav.delete(); } catch (Throwable ignored) {}
                                        if (activeCloudTtsPlayer == player) activeCloudTtsPlayer = null;
                                        if (myTtsGen == activeTtsGeneration) {
                                            isTtsSpeaking = false;
                                            isWakePromptSpeaking = false;
                                            lastTtsEndMs = System.currentTimeMillis();
                                            allowBargeInStopDuringTts = false;
                                            serviceAwareOfTts = false;
                                            suppressBargeInForMediaLaunch = false;
                                            releaseTempWakeLock();
                                            boolean openFollowUp = !isWakePrompt && reopenFollowUpAfterTts && !isActivityVisible && alwaysOnWakeWord && listeningDesired;
                                            reopenFollowUpAfterTts = false;
                                            if (openFollowUp) {
                                                isFollowUpWindow = true;
                                                bgCommandWindowUntil = lastTtsEndMs + 5000L;
                                                activeSpeechWindowUntilMs = lastTtsEndMs + 5000L;
                                                showOrbIfChanged("Listening (5s)...", true);
                                            } else {
                                                abandonBgAudioFocus();
                                                if (!isActivityVisible) {
                                                    lastShownOrbText = "";
                                                    lastShownOrbPulse = false;
                                                    boolean onLockScreen = false;
                                                    try {
                                                        android.app.KeyguardManager kmOrb = (android.app.KeyguardManager) getSystemService(KEYGUARD_SERVICE);
                                                        onLockScreen = kmOrb != null && kmOrb.isKeyguardLocked();
                                                    } catch (Throwable ignored) {
                                                    }
                                                    long holdMs = onLockScreen ? 5200L : 2400L;
                                                    orbHoldUntilMs = lastTtsEndMs + holdMs;
                                                    JarvisFloatingOrb.scheduleAutoHide(holdMs);
                                                }
                                            }
                                            syncListeningPipeline();
                                            if (!openFollowUp && shouldResumeExternalMediaAfterReply && pausedExternalMediaForCommand) {
                                                shouldResumeExternalMediaAfterReply = false;
                                                resumePausedExternalMediaIfAny();
                                            }
                                        }
                                    });
                                    mp.setOnErrorListener((player, what, extra) -> {
                                        try { player.release(); } catch (Throwable ignored) {}
                                        try { finalWav.delete(); } catch (Throwable ignored) {}
                                        if (activeCloudTtsPlayer == player) activeCloudTtsPlayer = null;
                                        if (myTtsGen == activeTtsGeneration) {
                                            speakWithLocalBgTts(cleanText, rate, isWakePrompt, allowBargeIn, myTtsGen);
                                        }
                                        return true;
                                    });
                                    activeCloudTtsPlayer = mp;
                                    mp.prepare();
                                    mp.start();
                                } catch (Throwable ignored) {
                                    try { finalWav.delete(); } catch (Throwable ignored2) {}
                                    speakWithLocalBgTts(cleanText, rate, isWakePrompt, allowBargeIn, myTtsGen);
                                }
                            });
                        } catch (Throwable ignored) {
                            if (wavFile != null) { try { wavFile.delete(); } catch (Throwable ignored2) {} }
                            localFallbackSpeak.run();
                        } finally {
                            if (conn != null) conn.disconnect();
                        }
                    });
                    return;
                }
                speakWithLocalBgTts(cleanText, rate, isWakePrompt, allowBargeIn, myTtsGen);
            } catch (Throwable ignored) {
                isTtsSpeaking = false;
                isWakePromptSpeaking = false;
                allowBargeInStopDuringTts = false;
                serviceAwareOfTts = false;
                abandonBgAudioFocus();
                releaseTempWakeLock();
            }
        };
        if (Looper.myLooper() == Looper.getMainLooper()) {
            speakTask.run();
        } else {
            mainHandler.post(speakTask);
        }
    }

    private void speakWithLocalBgTts(String cleanText, float rate, boolean isWakePrompt, boolean allowBargeIn, int myTtsGen) {
        try {
                if (bgTts == null || !bgTtsReady) return;
                if (myTtsGen != activeTtsGeneration) return;
                Bundle params = new Bundle();
                params.putInt(TextToSpeech.Engine.KEY_PARAM_STREAM, AudioManager.STREAM_MUSIC);
                params.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, 1.0f);
                String uttId = isWakePrompt ? "jarvis-wake-prompt" : ("jarvis-bg-" + System.currentTimeMillis());
                int speakRes = bgTts.speak(cleanText, TextToSpeech.QUEUE_FLUSH, params, uttId);
                if (speakRes == TextToSpeech.ERROR) {
                    bgTtsReady = false;
                    pendingBgSpeechText = cleanText;
                    pendingBgSpeechRate = rate;
                    pendingBgSpeechIsWake = isWakePrompt;
                    isTtsSpeaking = false;
                    isWakePromptSpeaking = false;
                    allowBargeInStopDuringTts = false;
                    serviceAwareOfTts = false;
                    initBackgroundTts();
                    if (isCallAnnouncementSpeaking) {
                        completeCallAnnouncementCycle();
                    }
                    return;
                }
                if (!isWakePrompt && allowBargeIn && shouldListenNow()) {
                    scheduleRecognizerRestart(340L);
                }
                long safetyMs = Math.max(isCallAnnouncementSpeaking ? 16000L : 1800L, Math.min(35000L, cleanText.length() * (isCallAnnouncementSpeaking ? 185L : 120L) + (isCallAnnouncementSpeaking ? 5000L : 1800L)));
                mainHandler.postDelayed(() -> {
                    if (myTtsGen == activeTtsGeneration && isTtsSpeaking) {
                        isTtsSpeaking = false;
                        isWakePromptSpeaking = false;
                        if (isCallAnnouncementSpeaking) {
                            completeCallAnnouncementCycle();
                        }
                        lastTtsEndMs = System.currentTimeMillis();
                        allowBargeInStopDuringTts = false;
                        serviceAwareOfTts = false;
                        releaseTempWakeLock();
                        boolean openFollowUp = !isWakePrompt && reopenFollowUpAfterTts && !isActivityVisible && alwaysOnWakeWord && listeningDesired;
                        reopenFollowUpAfterTts = false;
                        if (openFollowUp) {
                            isFollowUpWindow = true;
                            bgCommandWindowUntil = lastTtsEndMs + 5000L;
                            activeSpeechWindowUntilMs = lastTtsEndMs + 5000L;
                            showOrbIfChanged("Listening (5s)...", true);
                        } else if (!isWakePrompt && !isActivityVisible) {
                            abandonBgAudioFocus();
                            lastShownOrbText = "";
                            lastShownOrbPulse = false;
                            boolean onLockScreen = false;
                            try {
                                android.app.KeyguardManager kmOrb = (android.app.KeyguardManager) getSystemService(KEYGUARD_SERVICE);
                                onLockScreen = kmOrb != null && kmOrb.isKeyguardLocked();
                            } catch (Throwable ignored) {
                            }
                            long holdMs = onLockScreen ? 5200L : 2000L;
                            orbHoldUntilMs = lastTtsEndMs + holdMs;
                            JarvisFloatingOrb.scheduleAutoHide(holdMs);
                        }
                        if (shouldListenNow() && !recognizerActive && !recognizerStarting) {
                            syncListeningPipeline();
                        }
                    }
                }, safetyMs);
            } catch (Exception ignored) {
                isTtsSpeaking = false;
                isWakePromptSpeaking = false;
                lastTtsEndMs = System.currentTimeMillis();
                allowBargeInStopDuringTts = false;
                serviceAwareOfTts = false;
                abandonBgAudioFocus();
                releaseTempWakeLock();
            }
    }

    private void waitForTtsEndThenVerifyOwner(boolean isHindi, Runnable verifiedAction, int attempt) {
        if (!isServiceRunning) return;
        if (isTtsSpeaking && attempt < 26) {
            if (mainHandler != null) {
                mainHandler.postDelayed(() -> waitForTtsEndThenVerifyOwner(isHindi, verifiedAction, attempt + 1), 160L);
            }
            return;
        }
        JarvisVoiceAuth.verifyOwnerVoiceAsync(this, (matched, score, reason) -> {
            if (matched) {
                JarvisVoiceAuth.markOwnerVerifiedNow();
                if (verifiedAction != null) {
                    verifiedAction.run();
                }
            } else {
                reopenFollowUpAfterTts = false;
                bgCommandWindowUntil = 0L;
                activeSpeechWindowUntilMs = 0L;
                manualWindowUntilMs = 0L;
                suppressBargeInForMediaLaunch = true;
                boolean unclearCapture = "no_speech".equals(reason) || "mic_unavailable".equals(reason) || "error".equals(reason);
                if (unclearCapture) {
                    showOrbIfChanged(isHindi ? "आवाज़ साफ़ नहीं आई, सर" : "Didn't catch that clearly, Sir", false);
                    speakInBackground(
                        isHindi ? "माफ़ कीजिए सर, आवाज़ साफ़ नहीं आई। कृपया एक बार फिर बोलिए।" : "Pardon me, Sir—I did not catch your voice clearly. Please try once more.",
                        1.05f,
                        false
                    );
                } else {
                    showOrbIfChanged(isHindi ? "ओनर की आवाज मैच नहीं हुई" : "Owner voice did not match", false);
                    speakInBackground(
                        isHindi ? "क्षमा कीजिए, ओनर की आवाज सत्यापित नहीं हुई। फोन सुरक्षित रूप से लॉक रहेगा।" : "Apologies—owner voice was not verified. The device remains locked.",
                        1.04f,
                        false
                    );
                }
            }
        });
    }

    private void runLockedActionWithVoiceCheck(boolean isHindi, Runnable verifiedAction) {
        // Owner voice verification is strictly enforced ONLY for lock phone & unlock phone commands.
        // Info/Q&A, songs, search, and opening apps work immediately for anyone even on the lock screen.
        if (verifiedAction != null) {
            verifiedAction.run();
        }
    }

    private void selectBestVoiceForLocale(TextToSpeech engine, Locale targetLoc) {
        if (engine == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.LOLLIPOP) return;
        try {
            Set<Voice> voices = engine.getVoices();
            if (voices == null || voices.isEmpty()) return;
            String wantLang = targetLoc != null ? targetLoc.getLanguage().toLowerCase(Locale.ROOT) : "en";
            Voice best = null;
            int bestScore = -1;
            for (Voice v : voices) {
                if (v == null || v.getLocale() == null) continue;
                Set<String> features = v.getFeatures();
                if (features != null && features.contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)) continue;
                String vLang = v.getLocale().getLanguage().toLowerCase(Locale.ROOT);
                if (!vLang.equals(wantLang)) continue;
                String vCountry = v.getLocale().getCountry().toUpperCase(Locale.ROOT);
                String vName = v.getName() != null ? v.getName().toLowerCase(Locale.ROOT) : "";
                int score = 10;
                if (v.getQuality() >= Voice.QUALITY_VERY_HIGH) score += 48;
                else if (v.getQuality() >= Voice.QUALITY_HIGH) score += 36;
                else if (v.getQuality() >= Voice.QUALITY_NORMAL) score += 16;
                // Strongly favor local/offline high-clarity voices so replies begin instantaneously with zero cloud delay
                if (!v.isNetworkConnectionRequired()) score += 32;
                if (v.getLatency() <= Voice.LATENCY_NORMAL) score += 18;
                if ("en".equals(wantLang)) {
                    if ("IN".equals(vCountry)) score += 24;
                    else if ("GB".equals(vCountry)) score += 20;
                    else if ("US".equals(vCountry)) score += 16;
                } else if ("hi".equals(wantLang) && "IN".equals(vCountry)) {
                    score += 24;
                }
                if (vName.contains("neural") || vName.contains("natural") || vName.contains("wavenet") || vName.contains("studio") || vName.contains("enhanced") || vName.contains("siri") || vName.contains("hd")) {
                    score += 28;
                }
                if (vName.contains("iom") || vName.contains("iob") || vName.contains("rjs") || vName.contains("tpd") || vName.contains("sfb") || vName.contains("sfc") || vName.contains("enf") || vName.contains("hid") || vName.contains("sfg") || vName.contains("gba")) {
                    score += 20;
                }
                if (score > bestScore) {
                    bestScore = score;
                    best = v;
                }
            }
            if (best != null) {
                engine.setVoice(best);
            }
        } catch (Throwable ignored) {
        }
    }

    public static void speakSystemNotice(String message, float rate) {
        JarvisBackgroundService svc = activeServiceInstance;
        if (svc == null || svc.mainHandler == null || message == null || message.trim().isEmpty()) return;
        svc.mainHandler.post(() -> {
            if (!svc.isPhoneCallActive && !isVoiceAuthSampling) {
                svc.speakInBackground(message.trim(), rate, false);
            }
        });
    }

    public static void onImportantNotificationArrived(String appLabel, String sender, String body) {
        JarvisBackgroundService svc = activeServiceInstance;
        if (svc == null || svc.mainHandler == null) return;
        if (!JarvisCommandHelper.isAutoReadNotifications(svc)) return;
        if (svc.isPhoneCallActive || isTtsSpeaking || isVoiceAuthSampling) return;
        svc.mainHandler.post(() -> {
            long now = System.currentTimeMillis();
            if (svc.isPhoneCallActive || isTtsSpeaking || now < svc.bgCommandWindowUntil) return;
            boolean isHi = svc.recognitionLang != null && svc.recognitionLang.toLowerCase(Locale.ROOT).startsWith("hi");
            String shortBody = body != null && body.length() > 75 ? body.substring(0, 72) + "..." : (body != null ? body : "");
            String msg;
            if (sender != null && !sender.isEmpty()) {
                msg = isHi
                    ? "सर, " + appLabel + " पर " + sender + " का मैसेज आया है: " + shortBody
                    : "Sir, new message on " + appLabel + " from " + sender + ": " + shortBody;
            } else {
                msg = isHi
                    ? "सर, " + appLabel + " का नोटिफिकेशन आया है: " + shortBody
                    : "Sir, notification from " + appLabel + ": " + shortBody;
            }
            svc.speakInBackground(msg, 1.04f, false);
        });
    }

    private void checkProactiveBatteryAlert() {
        long now = System.currentTimeMillis();
        if (now - lastBatteryCheckMs < 55000L) return;
        lastBatteryCheckMs = now;
        if (isPhoneCallActive || isTtsSpeaking || now < bgCommandWindowUntil) return;
        try {
            Intent batteryStatus = registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
            if (batteryStatus == null) return;
            int level = batteryStatus.getIntExtra(BatteryManager.EXTRA_LEVEL, -1);
            int scale = batteryStatus.getIntExtra(BatteryManager.EXTRA_SCALE, -1);
            int status = batteryStatus.getIntExtra(BatteryManager.EXTRA_STATUS, -1);
            boolean isCharging = status == BatteryManager.BATTERY_STATUS_CHARGING || status == BatteryManager.BATTERY_STATUS_FULL;
            if (level >= 0 && scale > 0 && !isCharging) {
                int pct = Math.round((level * 100f) / scale);
                if (pct > 0 && pct <= 20 && (now - lastLowBatteryAlertMs) > 2700000L) {
                    lastLowBatteryAlertMs = now;
                    boolean isHi = recognitionLang != null && recognitionLang.toLowerCase(Locale.ROOT).startsWith("hi");
                    speakInBackground(
                        isHi
                            ? "सर, फोन की बैटरी " + pct + "% बची है। चार्जर लगाने की सलाह देता हूँ।"
                            : "Sir, power reserve is down to " + pct + "%. I recommend connecting a charger soon.",
                        1.02f,
                        false
                    );
                }
            }
        } catch (Throwable ignored) {
        }
    }

    private void checkMorningBriefingOnUnlock() {
        if (isPhoneCallActive || isTtsSpeaking || System.currentTimeMillis() < bgCommandWindowUntil) return;
        try {
            long now = System.currentTimeMillis();
            SharedPreferences prefs = getSharedPreferences("jarvis_prefs", MODE_PRIVATE);
            long lastGreetedAt = prefs.getLong("lastWelcomeGreetedAtMs", 0L);
            // Greet after a real break (20+ mins) or on first unlock of the morning
            Calendar cal = Calendar.getInstance();
            int hour = cal.get(Calendar.HOUR_OF_DAY);
            String todayKey = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(cal.getTime());
            String lastBriefed = prefs.getString("lastMorningBriefingDate", "");
            boolean isFirstMorningBrief = (hour >= 5 && hour <= 11) && !todayKey.equals(lastBriefed);
            if (!isFirstMorningBrief && lastGreetedAt > 0L && (now - lastGreetedAt) < 45L * 1000L) {
                return;
            }
            prefs.edit().putLong("lastWelcomeGreetedAtMs", now).apply();
            if (isFirstMorningBrief) {
                prefs.edit().putString("lastMorningBriefingDate", todayKey).apply();
            }

            int bat = JarvisCommandHelper.getBatteryPercent(this);
            int unread = JarvisNotificationListenerService.getUnreadCount();
            String timeNow = new SimpleDateFormat("hh:mm a", Locale.US).format(cal.getTime());
            boolean isHi = recognitionLang != null && recognitionLang.toLowerCase(Locale.ROOT).startsWith("hi");
            String greet;
            if (isHi) {
                if (hour >= 5 && hour < 12) greet = "सुप्रभात सर, वेलकम बैक!";
                else if (hour >= 12 && hour < 17) greet = "गुड आफ्टरनून सर, वेलकम बैक!";
                else if (hour >= 17 && hour < 22) greet = "गुड इवनिंग सर, वेलकम बैक!";
                else greet = "वेलकम बैक, सर!";
            } else {
                if (hour >= 5 && hour < 12) greet = "Good morning, Sir. Welcome back!";
                else if (hour >= 12 && hour < 17) greet = "Good afternoon, Sir. Welcome back!";
                else if (hour >= 17 && hour < 22) greet = "Good evening, Sir. Welcome back!";
                else greet = "Welcome back, Sir!";
            }
            String msg;
            if (isFirstMorningBrief) {
                if (isHi) {
                    msg = greet + " अभी " + timeNow + " हुए हैं"
                        + (bat >= 0 ? ", बैटरी " + bat + "% है" : "")
                        + (unread > 0 ? ", और " + unread + " ज़रूरी नोटिफिकेशन हैं।" : "। सभी सिस्टम तैयार हैं।");
                } else {
                    msg = greet + " It is " + timeNow
                        + (bat >= 0 ? ", battery is at " + bat + "%" : "")
                        + (unread > 0 ? ", and you have " + unread + " important notification" + (unread == 1 ? "" : "s") + "." : ". All systems are online.");
                }
            } else {
                msg = greet;
            }
            showOrbIfChanged(msg, true);
            orbHoldUntilMs = now + (isFirstMorningBrief ? 6500L : 4000L);
            speakInBackground(msg, 1.12f, false);
        } catch (Throwable ignored) {
        }
    }

    private Locale detectTtsLocale(String text, String prefLang) {
        if (text != null) {
            if (text.matches(".*[\\\\u0900-\\\\u097F].*")) return Locale.forLanguageTag("hi-IN");
            if (text.matches(".*[\\\\u0980-\\\\u09FF].*")) return Locale.forLanguageTag("bn-IN");
            if (text.matches(".*[\\\\u0B80-\\\\u0BFF].*")) return Locale.forLanguageTag("ta-IN");
            if (text.matches(".*[\\\\u0C00-\\\\u0C7F].*")) return Locale.forLanguageTag("te-IN");
            if (text.matches(".*[\\\\u0A80-\\\\u0AFF].*")) return Locale.forLanguageTag("gu-IN");
            if (text.matches(".*[\\\\u0600-\\\\u06FF].*")) return Locale.forLanguageTag("ur-PK");
        }
        if (prefLang != null && !prefLang.trim().isEmpty()) {
            return Locale.forLanguageTag(prefLang.trim());
        }
        return Locale.US;
    }

    private void updateNotificationText(String statusLine) {
        try {
            String safeLine = statusLine != null ? statusLine : "";
            if (safeLine.equals(lastNotificationText)) return;
            lastNotificationText = safeLine;
            NotificationManager nm = getSystemService(NotificationManager.class);
            if (nm == null) return;
            Intent launchIntent = new Intent(this, MainActivity.class);
            launchIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            int pendingFlags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                ? PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT
                : PendingIntent.FLAG_UPDATE_CURRENT;
            PendingIntent pendingIntent = PendingIntent.getActivity(this, 0, launchIntent, pendingFlags);
            Notification notification = new NotificationCompat.Builder(this, CHANNEL_ID)
                .setContentTitle("J.A.R.V.I.S. AI Standby")
                .setContentText(safeLine)
                .setSmallIcon(android.R.drawable.ic_btn_speak_now)
                .setContentIntent(pendingIntent)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setSilent(true)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .build();
            nm.notify(NOTIFICATION_ID, notification);
        } catch (Exception ignored) {
        }
    }

    private boolean isInActiveSpeechSession() {
        long now = System.currentTimeMillis();
        return isActivityVisible
            || (now < activeSpeechWindowUntilMs)
            || (now < manualWindowUntilMs)
            || (now < bgCommandWindowUntil)
            || (isTtsSpeaking && allowBargeInStopDuringTts);
    }

    /**
     * Hybrid background wake engine for Samsung Galaxy F15 5G:
     * - Screen ON (home screen, apps, or lock screen awake), no external media playing, cool battery (<39.5C), >=15% charge:
     *   keep SpeechRecognizer directly ready so the VERY FIRST "Jarvis" is never swallowed during AudioRecord -> SpeechRecognizer handoff!
     * - Screen OFF (deep sleep), media playing, warm battery, or 3+ consecutive recognizer failures:
     *   automatically stay on ultra-cool low-power AudioRecord VAD so the phone stays cool all day.
     */
    private boolean shouldUseDirectRecognizer() {
        if (isInActiveSpeechSession()) return true;
        if (!alwaysOnWakeWord || !listeningDesired || !hasMicPermission()) return false;
        long now = System.currentTimeMillis();
        if (speechRecognizerFailFallbackUntilMs > 0L && now < speechRecognizerFailFallbackUntilMs) return false;
        if (now < postFalseMediaCooldownUntilMs) return false;
        PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
        boolean screenOn = pm == null || pm.isInteractive();
        if (!screenOn) return false;
        AudioManager am = (AudioManager) getSystemService(AUDIO_SERVICE);
        if (hasExternalMediaPlaybackActive(am)) return false;
        if (lastMediaActiveMs > 0L && (now - lastMediaActiveMs) < 4000L) return false;
        double tempC = JarvisCommandHelper.getBatteryTempCelsius(this);
        if (tempC >= 39.5) return false;
        int batPct = JarvisCommandHelper.getBatteryPercent(this);
        if (batPct >= 0 && batPct < 15) return false;
        return bgSpeechFailStreak < 4;
    }

    private void triggerProactiveCoachAlert(boolean forcedTest) {
        if (isPhoneCallActive || isTtsSpeaking || isVoiceAuthSampling) return;
        long now = System.currentTimeMillis();
        if (!forcedTest && (now < bgCommandWindowUntil || !JarvisCommandHelper.isProactiveCoachEnabled(this))) return;
        lastCoachAlertAtMs = now;
        screenOnAccumulatedMs = 0L;
        if (screenSessionResumedAtMs > 0L) {
            screenSessionResumedAtMs = now;
        }
        String coachMsg = JarvisCommandHelper.getScreenBreakMessage(this);
        try {
            String sugJson = JarvisCommandHelper.getCustomSuggestionsJson(this);
            JSONArray sugArr = new JSONArray(sugJson);
            if (sugArr.length() > 0) {
                int idx = nextSuggestionCursor % (sugArr.length() + 1);
                nextSuggestionCursor++;
                if (idx > 0) {
                    String extraSug = sugArr.optString(idx - 1, "").trim();
                    if (!extraSug.isEmpty()) {
                        coachMsg = "बॉस, याद रखिए: " + extraSug;
                    }
                }
            }
        } catch (Exception ignored) {
        }
        JarvisCommandHelper.wakeScreenBriefly(this, 5000L);
        acquireTempWakeLock(8000L);
        reopenFollowUpAfterTts = true;
        speakInBackground(coachMsg, 1.00f, false);
    }

    private void checkProactiveScreenCoach() {
        long now = System.currentTimeMillis();
        if (!JarvisCommandHelper.isProactiveCoachEnabled(this)) return;
        if (isPhoneCallActive || isTtsSpeaking || now < bgCommandWindowUntil) return;
        PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
        if (pm == null || !pm.isInteractive()) return;
        if (screenSessionResumedAtMs == 0L) {
            screenSessionResumedAtMs = now;
        }
        long activeMs = screenOnAccumulatedMs + Math.max(0L, now - screenSessionResumedAtMs);
        long thresholdMs = JarvisCommandHelper.getScreenBreakMinutes(this) * 60000L;
        if (activeMs >= thresholdMs && (now - lastCoachAlertAtMs) >= Math.min(thresholdMs, 60000L)) {
            triggerProactiveCoachAlert(false);
        }
    }

    private void fireReminderNow(String remId, String remText, boolean isDaily) {
        String spoken = "सर, आपका रिमाइंडर है: " + remText + "।";
        JarvisCommandHelper.wakeScreenBriefly(this, 6000L);
        acquireTempWakeLock(9000L);
        reopenFollowUpAfterTts = true;
        speakInBackground(spoken, 1.00f, false);
    }

    private void checkDueScheduledReminders() {
        long now = System.currentTimeMillis();
        if ((now - lastReminderCheckMs) < 9000L) return;
        lastReminderCheckMs = now;
        if (isPhoneCallActive || isVoiceAuthSampling) return;
        try {
            String raw = JarvisCommandHelper.getScheduledRemindersJson(this);
            JSONArray arr = new JSONArray(raw);
            if (arr.length() == 0) return;
            boolean changed = false;
            String fireId = "";
            String fireText = "";
            boolean fireDaily = false;
            JSONArray updated = new JSONArray();
            for (int i = 0; i < arr.length(); i++) {
                JSONObject item = arr.optJSONObject(i);
                if (item == null) continue;
                boolean fired = item.optBoolean("fired", false);
                long triggerAt = item.optLong("triggerAtMs", 0L);
                boolean daily = item.optBoolean("daily", false);
                String text = item.optString("text", "").trim();
                String id = item.optString("id", "");
                if (!fired && triggerAt > 0L && now >= triggerAt && !text.isEmpty() && fireText.isEmpty()) {
                    fireId = id;
                    fireText = text;
                    fireDaily = daily;
                    changed = true;
                    if (daily) {
                        long nextMs = triggerAt;
                        while (nextMs <= now + 5000L) nextMs += 86400000L;
                        item.put("triggerAtMs", nextMs);
                        item.put("fired", false);
                        updated.put(item);
                    }
                    // non-daily reminder gets removed cleanly once triggered
                } else {
                    updated.put(item);
                }
            }
            if (changed) {
                getSharedPreferences("jarvis_prefs", MODE_PRIVATE)
                    .edit()
                    .putString("savedRemindersJson", updated.toString())
                    .apply();
                if (!fireText.isEmpty()) {
                    fireReminderNow(fireId, fireText, fireDaily);
                }
            }
        } catch (Throwable ignored) {
        }
    }

    private void syncListeningPipeline() {
        if (mainHandler == null) return;
        boolean wantsListen = shouldListenNow();
        if (!wantsListen) {
            stopStandbyGateSync();
            if (recognizerActive || recognizerStarting) {
                if (isTtsSpeaking) {
                    pauseRecognizerForTts();
                } else {
                    pauseRecognizerForMedia();
                }
            }
            return;
        }

        if (isTtsSpeaking && !allowBargeInStopDuringTts && !isWakePromptSpeaking) {
            stopStandbyGateSync();
            pauseRecognizerForTts();
            return;
        }

        if (isInActiveSpeechSession() || shouldUseDirectRecognizer()) {
            stopStandbyGateSync();
            if (!recognizerActive && !recognizerStarting && pendingRestartRunnable == null) {
                startRecognizerIfNeeded();
            }
        } else {
            boolean releasedRecognizer = false;
            if (recognizerActive || recognizerStarting) {
                if (!isInActiveSpeechSession() && !shouldUseDirectRecognizer()) {
                    pauseRecognizerForMedia();
                    releasedRecognizer = true;
                } else {
                    return;
                }
            }
            if (pendingRestartRunnable != null) {
                mainHandler.removeCallbacks(pendingRestartRunnable);
                pendingRestartRunnable = null;
            }
            ensureSpeechRecognizer();
            if (releasedRecognizer) {
                long delayUntil = System.currentTimeMillis() + 260L;
                vadGateCooldownUntilMs = Math.max(vadGateCooldownUntilMs, delayUntil);
                mainHandler.postDelayed(this::startStandbyGateIfNeeded, 260L);
            } else {
                startStandbyGateIfNeeded();
            }
        }
    }

    private void startStandbyGateIfNeeded() {
        if (!shouldListenNow() || isInActiveSpeechSession() || shouldUseDirectRecognizer() || isVoiceAuthSampling || isTtsSpeaking) {
            return;
        }
        long now = System.currentTimeMillis();
        if (now < vadGateCooldownUntilMs || now < postFalseMediaCooldownUntilMs) {
            return;
        }
        synchronized (standbyGateLock) {
            if (standbyGateRunning && standbyGateThread != null && standbyGateThread.isAlive()) {
                return;
            }
            standbyGateRunning = true;
            Thread t = new Thread(this::runStandbyGateLoop, "JarvisStandbyVAD");
            t.setDaemon(true);
            standbyGateThread = t;
            t.start();
        }
    }

    private void stopStandbyGateSync() {
        Thread threadToJoin;
        AudioRecord recToStop;
        synchronized (standbyGateLock) {
            standbyGateRunning = false;
            threadToJoin = standbyGateThread;
            recToStop = standbyRecorder;
        }
        if (recToStop != null) {
            try {
                recToStop.stop();
            } catch (Throwable ignored) {
            }
        }
        if (threadToJoin != null && threadToJoin != Thread.currentThread()) {
            try {
                threadToJoin.join(85L);
            } catch (InterruptedException ignored) {
            }
        }
        synchronized (standbyGateLock) {
            if (standbyGateThread == threadToJoin) {
                standbyGateThread = null;
            }
            standbyRecorder = null;
        }
    }

    private void runStandbyGateLoop() {
        AudioRecord localRec = null;
        AcousticEchoCanceler aecEffect = null;
        AutomaticGainControl agcEffect = null;
        NoiseSuppressor nsEffect = null;
        boolean voiceTriggered = false;
        boolean openFailed = false;
        try {
            int minBuf = AudioRecord.getMinBufferSize(
                VAD_SAMPLE_RATE,
                AudioFormat.CHANNEL_IN_MONO,
                AudioFormat.ENCODING_PCM_16BIT
            );
            if (minBuf <= 0) minBuf = 3200;
            int bufBytes = Math.max(minBuf, 4096);

            // Try all 3 audio sources inside the same loop so silent zero-frames on one source never sleep or lock out standby mic
            int[] sources = preferMicSourceInVad
                ? new int[]{ MediaRecorder.AudioSource.MIC, MediaRecorder.AudioSource.VOICE_RECOGNITION, MediaRecorder.AudioSource.CAMCORDER }
                : new int[]{ MediaRecorder.AudioSource.VOICE_RECOGNITION, MediaRecorder.AudioSource.MIC, MediaRecorder.AudioSource.CAMCORDER };
            boolean anySourceWorked = false;
            AudioManager localAm = (AudioManager) getSystemService(AUDIO_SERVICE);
            PowerManager localPm = (PowerManager) getSystemService(POWER_SERVICE);
            short[] frame = new short[1024]; // 64ms responsive chunks @ 16kHz — catches "Jar-vis" syllables from 4-5m away without dropping!
            short[] ringBuf = new short[VAD_SAMPLE_RATE * 2];

            for (int srcIdx = 0; srcIdx < sources.length && standbyGateRunning && shouldListenNow() && !isInActiveSpeechSession() && !shouldUseDirectRecognizer() && !isVoiceAuthSampling && !isTtsSpeaking; srcIdx++) {
                int src = sources[srcIdx];
                localRec = null;
                aecEffect = null;
                agcEffect = null;
                nsEffect = null;
                boolean sourceReturnedZeros = false;
                boolean sourceReadFailed = false;
                try {
                    AudioRecord candidate = new AudioRecord(
                        src,
                        VAD_SAMPLE_RATE,
                        AudioFormat.CHANNEL_IN_MONO,
                        AudioFormat.ENCODING_PCM_16BIT,
                        bufBytes
                    );
                    if (candidate.getState() != AudioRecord.STATE_INITIALIZED) {
                        try { candidate.release(); } catch (Throwable ignored) {}
                        continue;
                    }
                    localRec = candidate;
                    try {
                        if (AcousticEchoCanceler.isAvailable()) {
                            aecEffect = AcousticEchoCanceler.create(localRec.getAudioSessionId());
                            if (aecEffect != null) aecEffect.setEnabled(true);
                        }
                    } catch (Throwable ignored) {
                    }
                    try {
                        if (AutomaticGainControl.isAvailable()) {
                            agcEffect = AutomaticGainControl.create(localRec.getAudioSessionId());
                            if (agcEffect != null) agcEffect.setEnabled(true);
                        }
                    } catch (Throwable ignored) {
                    }
                    // Skip extra software NoiseSuppressor on standby VAD — double NS on Samsung Galaxy F15 5G crushes 4-5m far-field voices!
                    synchronized (standbyGateLock) {
                        if (!standbyGateRunning) {
                            return;
                        }
                        standbyRecorder = localRec;
                    }

                    localRec.startRecording();
                    if (localRec.getRecordingState() != AudioRecord.RECORDSTATE_RECORDING) {
                        sourceReadFailed = true;
                    } else {
                        anySourceWorked = true;
                        standbyGateFailCount = 0;
                        vadMicBlockedBySystem = false;
                        boolean mediaActiveNow = hasExternalMediaPlaybackActive(localAm);
                        int ringWritePos = 0;
                        int ringTotalCollected = 0;
                        double prevIn = 0.0;
                        double prevHp = 0.0;
                        double prevRawHp = 0.0;
                        double noiseFloor = 0.00018;
                        double mediaFloor = 0.032;
                        int speechStreak = 0;
                        int warmupFrames = 2; // 128ms quick settle
                        int mediaPollCounter = 0;
                        int thermalPollCounter = 0;
                        int zeroFrames = 0;
                        boolean coolDownThrottle = false;

                        while (standbyGateRunning && shouldListenNow() && !isInActiveSpeechSession() && !shouldUseDirectRecognizer() && !isVoiceAuthSampling && !isTtsSpeaking) {
                            if (mediaActiveNow && System.currentTimeMillis() < postFalseMediaCooldownUntilMs) {
                                break;
                            }
                            int read = localRec.read(frame, 0, frame.length);
                            if (read <= 0) {
                                if (read < 0) {
                                    sourceReadFailed = true;
                                    break;
                                }
                                try { Thread.sleep(10L); } catch (InterruptedException ignored) {}
                                continue;
                            }

                            // Fast native System.arraycopy into ring buffer (eliminates 1024 modulo ops per frame -> lower CPU & heat)
                            int copyLen = Math.min(read, ringBuf.length);
                            int firstPart = Math.min(copyLen, ringBuf.length - ringWritePos);
                            System.arraycopy(frame, 0, ringBuf, ringWritePos, firstPart);
                            if (firstPart < copyLen) {
                                System.arraycopy(frame, firstPart, ringBuf, 0, copyLen - firstPart);
                            }
                            ringWritePos = (ringWritePos + copyLen) % ringBuf.length;
                            ringTotalCollected += copyLen;

                            if (warmupFrames > 0) {
                                warmupFrames--;
                                continue;
                            }

                            if ((++mediaPollCounter % 4) == 0) {
                                mediaActiveNow = hasExternalMediaPlaybackActive(localAm);
                            }
                            // Throttle sampling when screen is OFF and device is warm or battery is low
                            if ((++thermalPollCounter % 20) == 0) {
                                double battTemp = JarvisCommandHelper.getBatteryTempCelsius(this);
                                int battPct = JarvisCommandHelper.getBatteryPercent(this);
                                boolean screenInteractive = localPm == null || localPm.isInteractive();
                                coolDownThrottle = (!screenInteractive) && (battTemp >= 40.0 || (battPct >= 0 && battPct < 15));
                            }

                            double sumSq = 0.0;
                            double rawSumSq = 0.0;
                            double diffSumSq = 0.0;
                            double peakAbs = 0.0;
                            int zc = 0;
                            int rawZc = 0;
                            double prevClarity = 0.0;
                            int processedCount = 0;
                            int sampleStep = coolDownThrottle ? 4 : 2;
                            for (int i = 0; i < read; i += sampleStep) {
                                processedCount++;
                                double x = frame[i] / 32768.0;
                                double hp = 0.96 * (prevHp + x - prevIn);
                                prevIn = x;
                                prevHp = hp;
                                rawSumSq += hp * hp;
                                double diff = hp - prevRawHp;
                                diffSumSq += diff * diff;
                                if (i > 0 && ((hp >= 0 && prevRawHp < 0) || (hp < 0 && prevRawHp >= 0))) {
                                    rawZc++;
                                }
                                prevRawHp = hp;

                                double v = hp * 9.0;
                                if (v > 0.96) v = 0.96;
                                else if (v < -0.96) v = -0.96;
                                double absV = v < 0 ? -v : v;
                                if (absV > peakAbs) peakAbs = absV;
                                sumSq += v * v;
                                if (i > 0 && ((v >= 0 && prevClarity < 0) || (v < 0 && prevClarity >= 0))) {
                                    zc++;
                                }
                                prevClarity = v;
                            }
                            if (processedCount <= 0) continue;
                            double rms = Math.sqrt(sumSq / processedCount);
                            double rawRms = Math.sqrt(rawSumSq / processedCount);
                            double diffRms = Math.sqrt(diffSumSq / processedCount);
                            if (peakAbs == 0.0) {
                                zeroFrames++;
                                if (zeroFrames >= 24) {
                                    sourceReturnedZeros = true;
                                    break;
                                }
                                continue;
                            }
                            zeroFrames = 0;
                            if (vadMicBlockedBySystem) {
                                vadMicBlockedBySystem = false;
                                standbyGateFailCount = 0;
                            }

                            double zcr = (double) zc / processedCount;
                            double rawZcr = (double) rawZc / processedCount;

                            if (mediaActiveNow) {
                                // Balanced YouTube / Reels / Spotify gate: ignores steady music, wakes fast on deliberate "Hey Jarvis"!
                                double mediaMult = 1.95 + (Math.min(2, mediaFalseTriggerLevel) * 0.25);
                                double mediaTrig = Math.max(0.036, Math.min(0.22, mediaFloor * mediaMult));
                                boolean validMediaSpeech = rawRms > mediaTrig
                                    && rawZcr >= 0.014
                                    && rawZcr <= 0.58
                                    && diffRms > (rawRms * 0.13);
                                if (validMediaSpeech) {
                                    speechStreak++;
                                    if (speechStreak >= 3) {
                                        JarvisVoiceAuth.feedRollingStandbyAudio(ringBuf, ringWritePos, ringTotalCollected);
                                        voiceTriggered = true;
                                        break;
                                    }
                                } else {
                                    if (speechStreak > 0) speechStreak--;
                                    if (rawRms > 0.0005) {
                                        mediaFloor = mediaFloor * 0.92 + rawRms * 0.08;
                                        if (mediaFloor < 0.0070) mediaFloor = 0.0070;
                                        if (mediaFloor > 0.22) mediaFloor = 0.22;
                                    }
                                }
                            } else {
                                // Far-field 4-5m Samsung Galaxy F15 standby trigger: wakes sharply on first "Jarvis" across a room while ignoring steady fan hiss
                                double triggerThresh = Math.max(0.00013, Math.min(0.0024, noiseFloor * 1.28));
                                boolean validSpeechZcr = zcr >= 0.003 && zcr <= 0.68;
                                if (validSpeechZcr && (rms > triggerThresh * 1.65 || peakAbs > triggerThresh * 2.15)) {
                                    JarvisVoiceAuth.feedRollingStandbyAudio(ringBuf, ringWritePos, ringTotalCollected);
                                    voiceTriggered = true;
                                    break;
                                } else if (validSpeechZcr && (rms > triggerThresh || peakAbs > triggerThresh * 1.32)) {
                                    speechStreak++;
                                    if (speechStreak >= 2) {
                                        JarvisVoiceAuth.feedRollingStandbyAudio(ringBuf, ringWritePos, ringTotalCollected);
                                        voiceTriggered = true;
                                        break;
                                    }
                                } else {
                                    if (speechStreak > 0) speechStreak--;
                                    if (rms > 0.00001 && rms < triggerThresh) {
                                        if (rms < noiseFloor) {
                                            noiseFloor = noiseFloor * 0.85 + rms * 0.15;
                                        } else {
                                            noiseFloor = noiseFloor * 0.97 + rms * 0.03;
                                        }
                                        if (noiseFloor < 0.00008) noiseFloor = 0.00008;
                                        if (noiseFloor > 0.0020) noiseFloor = 0.0020;
                                    }
                                }
                            }
                        }
                    }
                } catch (Throwable ignored) {
                    sourceReadFailed = true;
                } finally {
                    if (sourceReturnedZeros || sourceReadFailed || voiceTriggered || !standbyGateRunning) {
                        if (aecEffect != null) {
                            try { aecEffect.release(); } catch (Throwable ignored) {}
                            aecEffect = null;
                        }
                        if (agcEffect != null) {
                            try { agcEffect.release(); } catch (Throwable ignored) {}
                            agcEffect = null;
                        }
                        if (nsEffect != null) {
                            try { nsEffect.release(); } catch (Throwable ignored) {}
                            nsEffect = null;
                        }
                        synchronized (standbyGateLock) {
                            if (standbyRecorder == localRec) {
                                standbyRecorder = null;
                            }
                        }
                        if (localRec != null) {
                            try { localRec.stop(); } catch (Throwable ignored) {}
                            try { localRec.release(); } catch (Throwable ignored) {}
                            localRec = null;
                        }
                    }
                }
                if (voiceTriggered) {
                    break;
                }
                if (sourceReturnedZeros || sourceReadFailed) {
                    anySourceWorked = false;
                    // Short 90ms breather lets Samsung MediaTek HAL release failed source before next source opens
                    try { Thread.sleep(90L); } catch (InterruptedException ignored) {}
                    continue;
                }
                break;
            }
            if (!anySourceWorked && !voiceTriggered) {
                openFailed = true;
            }
        } catch (Throwable ignored) {
            openFailed = true;
        } finally {
            if (aecEffect != null) {
                try { aecEffect.release(); } catch (Throwable ignored) {}
            }
            if (agcEffect != null) {
                try { agcEffect.release(); } catch (Throwable ignored) {}
            }
            if (nsEffect != null) {
                try { nsEffect.release(); } catch (Throwable ignored) {}
            }
            synchronized (standbyGateLock) {
                standbyGateRunning = false;
                if (standbyRecorder == localRec) {
                    standbyRecorder = null;
                }
                if (standbyGateThread == Thread.currentThread()) {
                    standbyGateThread = null;
                }
            }
            if (localRec != null) {
                try { localRec.stop(); } catch (Throwable ignored) {}
                try { localRec.release(); } catch (Throwable ignored) {}
            }
            if (openFailed) {
                standbyGateFailCount = Math.min(standbyGateFailCount + 1, 6);
                preferMicSourceInVad = !preferMicSourceInVad;
                // Only mark blocked after repeated real failures across all 3 sources so MediaTek HAL hiccups never silence Jarvis!
                vadMicBlockedBySystem = standbyGateFailCount >= 4;
                long backoffMs = standbyGateFailCount <= 1 ? 1200L : (standbyGateFailCount == 2 ? 2500L : 4000L);
                vadGateCooldownUntilMs = System.currentTimeMillis() + backoffMs;
            }
            if (voiceTriggered && mainHandler != null && shouldListenNow() && !isVoiceAuthSampling && !isTtsSpeaking) {
                long tNow = System.currentTimeMillis();
                // Hold a temp CPU wake lock immediately so Deep Doze cannot freeze the AudioRecord -> SpeechRecognizer handoff
                acquireTempWakeLock(16000L);
                AudioManager triggerAm = (AudioManager) getSystemService(AUDIO_SERVICE);
                boolean mediaAtTrig = hasExternalMediaPlaybackActive(triggerAm);
                if (mediaAtTrig && tNow < postFalseMediaCooldownUntilMs) {
                    return;
                }
                vadTriggeredAtMs = tNow;
                vadWakeMatchedInWindow = false;
                vadHotRetryCount = 0;
                if (!mediaAtTrig) {
                    speechRecognizerFailFallbackUntilMs = 0L;
                    // Wake phone out of sleep mode onto the Lock Screen so Jarvis Orb & reply show immediately
                    JarvisCommandHelper.wakeScreenBriefly(this, 10000L);
                }
                activeSpeechWindowUntilMs = tNow + (mediaAtTrig ? 3000L : 16000L);
                // 140ms handoff delay lets Samsung MediaTek HAL cleanly release AudioRecord before SpeechRecognizer opens
                mainHandler.postDelayed(this::startRecognizerIfNeeded, 140L);
            }
        }
    }

    private final Runnable watchdogRunnable = new Runnable() {
        @Override
        public void run() {
            if (isServiceRunning) {
                long now = System.currentTimeMillis();
                if (isTtsSpeaking && lastTtsEndMs > 0L && (now - lastTtsEndMs > 28000L)) {
                    isTtsSpeaking = false;
                    isWakePromptSpeaking = false;
                    allowBargeInStopDuringTts = false;
                    serviceAwareOfTts = false;
                    abandonBgAudioFocus();
                    releaseTempWakeLock();
                }
                if (recognizerStarting && !recognizerActive && (now - lastStartAttemptMs > 4000L)) {
                    preferOfflineSpeech = false;
                    // Alternate recognizer provider so we escape a hung Samsung or Google speech service
                    useSystemDefaultRecognizer = !useSystemDefaultRecognizer;
                    resetRecognizerInstance();
                }
                if (speechRecognizerFailFallbackUntilMs > 0L && now >= speechRecognizerFailFallbackUntilMs) {
                    speechRecognizerFailFallbackUntilMs = 0L;
                    bgSpeechFailStreak = 0;
                    preferOfflineSpeech = false;
                    useSystemDefaultRecognizer = !useSystemDefaultRecognizer;
                }
                if (vadMicBlockedBySystem && now >= vadGateCooldownUntilMs) {
                    vadMicBlockedBySystem = false;
                    standbyGateFailCount = 0;
                }
                if (bgCommandWindowUntil > 0 && now >= bgCommandWindowUntil && !isTtsSpeaking) {
                    bgCommandWindowUntil = 0L;
                    isFollowUpWindow = false;
                    if (pausedExternalMediaForCommand && !isActivityVisible) {
                        shouldResumeExternalMediaAfterReply = false;
                        resumePausedExternalMediaIfAny();
                    }
                    if (!isActivityVisible && now >= orbHoldUntilMs) {
                        hideOrbIfShown();
                    }
                }
                checkProactiveBatteryAlert();
                checkProactiveScreenCoach();
                checkDueScheduledReminders();

                syncContinuousStandbyWakeLock();
                syncListeningPipeline();
                if (shouldListenNow() && !isActivityVisible && !isTtsSpeaking && !hasExternalMediaPlaybackActive((AudioManager) getSystemService(AUDIO_SERVICE))) {
                    if (bgCommandWindowUntil > now) {
                        String orbLbl = isFollowUpWindow
                            ? "Listening (5s)..."
                            : "Listening...";
                        showOrbIfChanged(orbLbl, true);
                    } else if (now >= orbHoldUntilMs) {
                        hideOrbIfShown();
                    }
                } else if (!shouldListenNow() && !isActivityVisible && !isTtsSpeaking && now >= orbHoldUntilMs) {
                    hideOrbIfShown();
                }
                promoteForegroundNotification();

                boolean logicalListening = hasMicPermission() && listeningDesired && !isVoiceAuthSampling && (isActivityVisible || alwaysOnWakeWord);
                if (isActivityVisible && (!hasBroadcastInitialState || logicalListening != lastBroadcastListening)) {
                    broadcastState(logicalListening);
                }
                PowerManager pmWatch = (PowerManager) getSystemService(POWER_SERVICE);
                boolean screenInteractive = pmWatch != null && pmWatch.isInteractive();
                long nextTickMs = (bgCommandWindowUntil > now) ? 1000L : (isActivityVisible ? 3500L : (screenInteractive ? 6000L : 15000L));
                mainHandler.postDelayed(this, nextTickMs);
            }
        }
    };

    private boolean hasMicPermission() {
        return ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
    }

    private static final String WAKE_PREFIX_PATTERN =
        "(?:hey|hay|he|ey|a|o|ok|okay|o\\\\s+k|yes|hi|hello|halo|helo|hullo|yo|ha|haan|oye|arre|arey|listen|sun|suno|bro|bhai|mr|mister|ए|हे|है|हैं|ये|ऐ|अरे|ओ|ओके|ओ\\\\s+के|यस|हाँ|हां|सुनो|सुन|भाई|हेलो|हैलो)";

    private List<String> buildWakeAliases(String rawWakeInput) {
        Set<String> set = new LinkedHashSet<>();
        String raw = rawWakeInput != null ? rawWakeInput.trim() : "Jarvis";
        if (raw.isEmpty()) raw = "Jarvis";
        String[] parts = raw.split("[,;|/\\\\n]+");
        Pattern stripPrefix = Pattern.compile("^" + WAKE_PREFIX_PATTERN + "[,\\\\s:-]+", Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);
        for (String p : parts) {
            String clean = p != null ? p.replaceAll("\\\\s+", " ").trim() : "";
            if (clean.isEmpty()) continue;
            set.add(clean.toLowerCase(Locale.ROOT));
            String base = stripPrefix.matcher(clean).replaceFirst("").replaceAll("\\\\s+", " ").trim();
            if (!base.isEmpty()) {
                set.add(base.toLowerCase(Locale.ROOT));
            }
        }
        if (set.isEmpty()) {
            set.add("jarvis");
        }
        return new ArrayList<>(set);
    }

    private void loadPrefs() {
        SharedPreferences prefs = getSharedPreferences("jarvis_prefs", MODE_PRIVATE);
        String rawWake = prefs.getString("wakeWord", "Jarvis").trim();
        if (rawWake.isEmpty()) rawWake = "Jarvis";
        wakeAliases = buildWakeAliases(rawWake);
        wakeWord = wakeAliases.get(0);
        recognitionLang = prefs.getString("langCode", "en-US");
        alwaysOnWakeWord = prefs.getBoolean("alwaysOnWakeWord", true);
        userExplicitlyStopped = prefs.getBoolean("userExplicitlyStopped", false);
        listeningDesired = prefs.getBoolean("listeningDesired", true);
        // Auto-heal accidental stale listeningDesired=false when Always-On Wake is enabled and user did not tap Stop
        if (alwaysOnWakeWord && !userExplicitlyStopped && !listeningDesired) {
            listeningDesired = true;
            prefs.edit().putBoolean("listeningDesired", true).apply();
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        loadPrefs();
        String action = intent != null ? intent.getAction() : null;

        if (ACTION_STOP_SPEAKING.equals(action)) {
            boolean fromUi = intent != null && intent.getBooleanExtra(EXTRA_FROM_UI, false);
            mainHandler.post(() -> stopAllSpeechAndActions(true, !fromUi));
            promoteForegroundNotification();
            return START_STICKY;
        } else if (ACTION_OPEN_COMMAND_WINDOW.equals(action)) {
            long dur = intent != null ? intent.getLongExtra("durationMs", 20000L) : 20000L;
            long nowCmd = System.currentTimeMillis();
            long exp = nowCmd + Math.max(8000L, Math.min(25000L, dur));
            vadMicBlockedBySystem = false;
            standbyGateFailCount = 0;
            vadGateCooldownUntilMs = 0L;
            isFollowUpWindow = false;
            manualWindowSetAtMs = nowCmd;
            manualWindowUntilMs = exp;
            activeSpeechWindowUntilMs = exp;
            silenceRecognizerBeep(false);
        } else if (ACTION_CLOSE_COMMAND_WINDOW.equals(action)) {
            manualWindowUntilMs = 0L;
            activeSpeechWindowUntilMs = 0L;
            bgCommandWindowUntil = 0L;
            isFollowUpWindow = false;
            reopenFollowUpAfterTts = false;
        } else if (ACTION_STOP_LISTENING.equals(action)) {
            listeningDesired = false;
            userExplicitlyStopped = true;
            manualWindowUntilMs = 0L;
            activeSpeechWindowUntilMs = 0L;
            isFollowUpWindow = false;
            reopenFollowUpAfterTts = false;
            getSharedPreferences("jarvis_prefs", MODE_PRIVATE).edit()
                .putBoolean("listeningDesired", false)
                .putBoolean("userExplicitlyStopped", true)
                .apply();
            stopStandbyGateSync();
            mainHandler.post(this::stopRecognizerInternal);
            hideOrbIfShown();
        } else if (ACTION_START_LISTENING.equals(action) || intent == null) {
            listeningDesired = true;
            userExplicitlyStopped = false;
            consecutiveErrors = 0;
            vadMicBlockedBySystem = false;
            standbyGateFailCount = 0;
            vadGateCooldownUntilMs = 0L;
            getSharedPreferences("jarvis_prefs", MODE_PRIVATE).edit()
                .putBoolean("listeningDesired", true)
                .putBoolean("userExplicitlyStopped", false)
                .apply();
            mainHandler.removeCallbacks(watchdogRunnable);
            mainHandler.postDelayed(watchdogRunnable, 1600L);
            if (isActivityVisible) {
                broadcastState(hasMicPermission());
            }
        } else if (ACTION_APP_RESUMED.equals(action)) {
            isActivityVisible = true;
            vadMicBlockedBySystem = false;
            standbyGateFailCount = 0;
            vadGateCooldownUntilMs = 0L;
            speechRecognizerFailFallbackUntilMs = 0L;
            bgSpeechFailStreak = 0;
            consecutiveErrors = 0;
            useSystemDefaultRecognizer = lastWorkingRecognizerWasDefault;
            lastForegroundWithMicType = false;
            isFollowUpWindow = false;
            reopenFollowUpAfterTts = false;
            if (alwaysOnWakeWord && !userExplicitlyStopped && !listeningDesired) {
                listeningDesired = true;
                getSharedPreferences("jarvis_prefs", MODE_PRIVATE).edit().putBoolean("listeningDesired", true).apply();
            }
            hideOrbIfShown();
            broadcastState(hasMicPermission() && listeningDesired);
        } else if (ACTION_APP_PAUSED.equals(action)) {
            isActivityVisible = false;
            manualWindowUntilMs = 0L;
            if (!alwaysOnWakeWord && System.currentTimeMillis() >= bgCommandWindowUntil) {
                activeSpeechWindowUntilMs = 0L;
            }
            if (bgCommandWindowUntil > System.currentTimeMillis()) {
                showOrbIfChanged(isFollowUpWindow ? "Listening (5s)..." : "Listening...", true);
            } else if (!isTtsSpeaking) {
                hideOrbIfShown();
            }
        } else if (ACTION_TOGGLE_ALWAYS_ON.equals(action)) {
            alwaysOnWakeWord = !alwaysOnWakeWord;
            vadMicBlockedBySystem = false;
            standbyGateFailCount = 0;
            vadGateCooldownUntilMs = 0L;
            getSharedPreferences("jarvis_prefs", MODE_PRIVATE).edit().putBoolean("alwaysOnWakeWord", alwaysOnWakeWord).apply();
            lastNotificationText = "";
            Intent syncIntent = new Intent(BROADCAST_SPEECH_EVENT);
            syncIntent.setPackage(getPackageName());
            syncIntent.putExtra("type", "always_on");
            syncIntent.putExtra("enabled", alwaysOnWakeWord);
            sendBroadcast(syncIntent);
        } else if (ACTION_TTS_STATE.equals(action) && intent != null) {
            boolean speaking = intent.getBooleanExtra("speaking", false);
            boolean allowBarge = intent.getBooleanExtra("allowBargeIn", false);
            boolean wakePrompt = intent.getBooleanExtra("isWakePrompt", false);
            boolean followUpAfter = intent.getBooleanExtra("followUpAfter", false);
            String spokenText = intent.getStringExtra("spokenText");
            if (spokenText != null && !spokenText.isEmpty()) {
                lastSpokenTextLower = spokenText.toLowerCase(Locale.ROOT);
            }
            isTtsSpeaking = speaking;
            isWakePromptSpeaking = speaking && wakePrompt;
            allowBargeInStopDuringTts = speaking && allowBarge;
            if (speaking) {
                if (followUpAfter) {
                    reopenFollowUpAfterTts = true;
                }
                silenceRecognizerBeep(false);
                if (!wakePrompt && !serviceAwareOfTts) {
                    serviceAwareOfTts = true;
                    stopStandbyGateSync();
                    mainHandler.post(() -> {
                        pauseRecognizerForTts();
                        if (allowBargeInStopDuringTts && shouldListenNow()) {
                            scheduleRecognizerRestart(750L);
                        }
                    });
                } else if (!wakePrompt && !allowBargeInStopDuringTts) {
                    stopStandbyGateSync();
                    mainHandler.post(this::pauseRecognizerForTts);
                }
            } else {
                isWakePromptSpeaking = false;
                lastTtsEndMs = System.currentTimeMillis();
                serviceAwareOfTts = false;
                if (reopenFollowUpAfterTts && !isActivityVisible && alwaysOnWakeWord && listeningDesired) {
                    reopenFollowUpAfterTts = false;
                    isFollowUpWindow = true;
                    bgCommandWindowUntil = lastTtsEndMs + 5000L;
                    activeSpeechWindowUntilMs = lastTtsEndMs + 5000L;
                } else {
                    reopenFollowUpAfterTts = false;
                    if (manualWindowUntilMs <= lastTtsEndMs && bgCommandWindowUntil <= lastTtsEndMs) {
                        activeSpeechWindowUntilMs = 0L;
                        isFollowUpWindow = false;
                    }
                }
            }
        } else if (ACTION_FIRE_REMINDER.equals(action) && intent != null) {
            final String remId = intent.getStringExtra("reminderId");
            final String remText = intent.getStringExtra("reminderText");
            mainHandler.post(() -> {
                if (remText != null && !remText.trim().isEmpty()) {
                    fireReminderNow(remId != null ? remId : "", remText.trim(), false);
                }
                checkDueScheduledReminders();
            });
        } else if (ACTION_TEST_PROACTIVE_COACH.equals(action)) {
            mainHandler.post(() -> triggerProactiveCoachAlert(true));
        } else if (ACTION_RELOAD_CONFIG.equals(action)) {
            lastNotificationText = "";
            if (alwaysOnWakeWord && !userExplicitlyStopped && !listeningDesired) {
                listeningDesired = true;
                getSharedPreferences("jarvis_prefs", MODE_PRIVATE).edit().putBoolean("listeningDesired", true).apply();
            }
            if (recognizerIntent != null) {
                String recLocale = resolveRecognizerLocale();
                recognizerIntent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, recLocale);
                recognizerIntent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, recLocale);
            }
        }

        promoteForegroundNotification();

        if (!listeningDesired) {
            stopStandbyGateSync();
            mainHandler.post(this::stopRecognizerInternal);
            hideOrbIfShown();
        } else {
            mainHandler.post(this::syncListeningPipeline);
            if (!isActivityVisible && bgCommandWindowUntil <= System.currentTimeMillis() && !isTtsSpeaking) {
                hideOrbIfShown();
            }
        }

        return START_STICKY;
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        super.onTaskRemoved(rootIntent);
        // Service is already START_STICKY with android:stopWithTask="false".
        // Avoid triggering AlarmManager restart on Android 14+ unless service actually stops,
        // so the foreground microphone permission lease stays intact across app switches.
    }

    private boolean isMediaOrBusyPackage(String pkg) {
        if (pkg == null || pkg.isEmpty() || pkg.equals(getPackageName())) return false;
        String p = pkg.toLowerCase(Locale.ROOT);
        // Only true hardware mic/call conflicts (camera/games/VoIP meetings) pause standby; YouTube/Spotify/Reels stay Always-On!
        return p.contains("camera")
            || p.contains("freefire")
            || p.contains("pubg")
            || p.contains("imobile")
            || p.contains("tencent.ig")
            || p.contains("zoom")
            || p.contains("teams");
    }

    private boolean hasExternalMediaPlaybackActive(AudioManager am) {
        if (isTtsSpeaking || mutedSystemForBeep || isCallAnnouncementSpeaking) return false;
        long now = System.currentTimeMillis();
        if (JarvisAccessibilityService.isEnabled(this)) {
            String fgPkg = JarvisAccessibilityService.currentForegroundPackage;
            if (isMediaOrBusyPackage(fgPkg)) {
                lastMediaActiveMs = now;
                mediaPlaybackActive = true;
                return true;
            }
        }
        if (am != null && am.isMusicActive()) {
            lastMediaActiveMs = now;
            mediaPlaybackActive = true;
            return true;
        }
        if (lastMediaActiveMs > 0L && (now - lastMediaActiveMs) < MEDIA_IDLE_HYSTERESIS_MS) {
            mediaPlaybackActive = true;
            return true;
        }
        mediaPlaybackActive = false;
        return false;
    }

    private void pauseExternalMediaForJarvisCommand() {
        try {
            AudioManager am = (AudioManager) getSystemService(AUDIO_SERVICE);
            if (am == null) return;
            boolean musicPlaying = am.isMusicActive() || hasExternalMediaPlaybackActive(am);
            if (!musicPlaying) return;
            long now = System.currentTimeMillis();
            if (!pausedExternalMediaForCommand || (now - pausedExternalMediaAtMs) > 4000L) {
                // Direct MediaSession pause first (pauses YouTube / Reels / Spotify reliably!) + media key fallback
                boolean pausedViaSession = JarvisCommandHelper.pauseActiveMediaSessions(this);
                if (!pausedViaSession) {
                    am.dispatchMediaKeyEvent(new android.view.KeyEvent(android.view.KeyEvent.ACTION_DOWN, android.view.KeyEvent.KEYCODE_MEDIA_PAUSE));
                    am.dispatchMediaKeyEvent(new android.view.KeyEvent(android.view.KeyEvent.ACTION_UP, android.view.KeyEvent.KEYCODE_MEDIA_PAUSE));
                }
                pausedExternalMediaForCommand = true;
                pausedExternalMediaAtMs = now;
                wePausedMediaForCommandAtMs = now;
                shouldResumeExternalMediaAfterReply = true;
                lastMediaActiveMs = 0L;
                mediaPlaybackActive = false;
            }
        } catch (Throwable ignored) {
        }
    }

    private void resumePausedExternalMediaIfAny() {
        try {
            if (!pausedExternalMediaForCommand) return;
            pausedExternalMediaForCommand = false;
            AudioManager am = (AudioManager) getSystemService(AUDIO_SERVICE);
            if (am != null && !am.isMusicActive()) {
                am.dispatchMediaKeyEvent(new android.view.KeyEvent(android.view.KeyEvent.ACTION_DOWN, android.view.KeyEvent.KEYCODE_MEDIA_PLAY));
                am.dispatchMediaKeyEvent(new android.view.KeyEvent(android.view.KeyEvent.ACTION_UP, android.view.KeyEvent.KEYCODE_MEDIA_PLAY));
            }
        } catch (Throwable ignored) {
        }
    }

    private boolean isSafeToPollMicInBackground() {
        if (isPhoneCallActive) {
            return false;
        }
        try {
            TelephonyManager tm = (TelephonyManager) getSystemService(TELEPHONY_SERVICE);
            if (tm != null && ContextCompat.checkSelfPermission(this, Manifest.permission.READ_PHONE_STATE) == PackageManager.PERMISSION_GRANTED) {
                if (tm.getCallState() != TelephonyManager.CALL_STATE_IDLE) {
                    return false;
                }
            }
        } catch (Throwable ignored) {
        }
        try {
            AudioManager am = (AudioManager) getSystemService(AUDIO_SERVICE);
            if (am != null) {
                int mode = am.getMode();
                if (mode == AudioManager.MODE_IN_CALL
                        || mode == AudioManager.MODE_IN_COMMUNICATION
                        || mode == AudioManager.MODE_RINGTONE) {
                    return false;
                }
            }
        } catch (Exception ignored) {
        }
        if (isActivityVisible) {
            return true;
        }
        long now = System.currentTimeMillis();
        if (now < bgCommandWindowUntil) {
            return true;
        }
        // Allow Siri-style screen-off wake listening when always-on standby is enabled
        if (!alwaysOnWakeWord) {
            try {
                PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
                if (pm != null && !pm.isInteractive()) {
                    return false;
                }
            } catch (Exception ignored) {
            }
        }
        return true;
    }

    private boolean shouldListenNow() {
        if (!hasMicPermission() || !listeningDesired) return false;
        if (isVoiceAuthSampling) return false;
        if (isTtsSpeaking && !allowBargeInStopDuringTts && !isWakePromptSpeaking) return false;
        long now = System.currentTimeMillis();
        if (!isActivityVisible && !alwaysOnWakeWord && now >= bgCommandWindowUntil) return false;
        return isSafeToPollMicInBackground();
    }

    private String computeStandbyNotificationLine() {
        if (!alwaysOnWakeWord) {
            return "Cool Standby Mode (Mic Off) • Tap Wake JARVIS anytime";
        }
        if (vadMicBlockedBySystem) {
            return "Always-On Standby • Reconnecting mic automatically...";
        }
        if (!isActivityVisible && System.currentTimeMillis() >= bgCommandWindowUntil && !isSafeToPollMicInBackground()) {
            return "Standby (Paused cleanly during call / screen off)";
        }
        String rawPref = getSharedPreferences("jarvis_prefs", MODE_PRIVATE).getString("wakeWord", "Jarvis").trim();
        String firstLabel = rawPref.split("[,;|/\\\\n]+")[0].trim();
        if (firstLabel.isEmpty()) firstLabel = capitalize(wakeWord);
        boolean hasPrefix = firstLabel.toLowerCase(Locale.ROOT).matches("^" + WAKE_PREFIX_PATTERN + "[,\\\\s]+.*");
        String displayPhrase = hasPrefix ? capitalize(firstLabel) : ("Hey " + capitalize(firstLabel));
        return "Always-On Standby: Say \\"" + displayPhrase + "\\" anywhere";
    }

    private void promoteForegroundNotification() {
        String statusLine = computeStandbyNotificationLine();
        boolean hasMicNow = hasMicPermission();
        if (statusLine.equals(lastNotificationText) && (hasMicNow == lastForegroundWithMicType)) {
            return;
        }
        lastNotificationText = statusLine;

        Intent launchIntent = new Intent(this, MainActivity.class);
        launchIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int pendingFlags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
            ? PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT
            : PendingIntent.FLAG_UPDATE_CURRENT;
        PendingIntent pendingIntent = PendingIntent.getActivity(this, 0, launchIntent, pendingFlags);

        Intent wakeTapIntent = new Intent(this, MainActivity.class);
        wakeTapIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        wakeTapIntent.putExtra(EXTRA_WAKE_COMMAND, "");
        PendingIntent wakePendingIntent = PendingIntent.getActivity(this, 1, wakeTapIntent, pendingFlags);

        Intent toggleMicIntent = new Intent(this, JarvisBackgroundService.class);
        toggleMicIntent.setAction(ACTION_TOGGLE_ALWAYS_ON);
        PendingIntent toggleMicPendingIntent = PendingIntent.getService(this, 2, toggleMicIntent, pendingFlags);

        Notification notification = new NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("J.A.R.V.I.S. AI Standby")
            .setContentText(statusLine)
            .setSmallIcon(android.R.drawable.ic_btn_speak_now)
            .setContentIntent(pendingIntent)
            .addAction(android.R.drawable.ic_btn_speak_now, "Wake JARVIS", wakePendingIntent)
            .addAction(android.R.drawable.ic_lock_silent_mode, alwaysOnWakeWord ? "Mic: ON" : "Mic: OFF", toggleMicPendingIntent)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .build();

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && hasMicNow) {
                startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE);
                lastForegroundWithMicType = true;
            } else if (Build.VERSION.SDK_INT < 34) {
                startForeground(NOTIFICATION_ID, notification);
                lastForegroundWithMicType = false;
            } else {
                // On Android 14+ (API 34+), untyped startForeground throws MissingForegroundServiceTypeException
                NotificationManager nmFg = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
                if (nmFg != null) nmFg.notify(NOTIFICATION_ID, notification);
                lastForegroundWithMicType = false;
            }
        } catch (Throwable e) {
            if (Build.VERSION.SDK_INT < 34) {
                try {
                    startForeground(NOTIFICATION_ID, notification);
                } catch (Throwable ignored) {
                }
            }
            lastForegroundWithMicType = false;
        }
    }

    private String capitalize(String s) {
        if (s == null || s.isEmpty()) return "Jarvis";
        return s.substring(0, 1).toUpperCase(Locale.ROOT) + s.substring(1);
    }

    private String resolveRecognizerLocale() {
        if (recognitionLang == null || recognitionLang.trim().isEmpty() || "en-us".equalsIgnoreCase(recognitionLang.trim())) {
            return "en-IN";
        }
        return recognitionLang.trim();
    }

    private SpeechRecognizer createBestSpeechRecognizer() {
        boolean wantsOffline = preferOfflineSpeech || !JarvisCommandHelper.isNetworkAvailable(this);
        if (wantsOffline && Build.VERSION.SDK_INT >= 31) {
            try {
                java.lang.reflect.Method availMethod = SpeechRecognizer.class.getMethod("isOnDeviceRecognitionAvailable", Context.class);
                Object avail = availMethod.invoke(null, this);
                if (Boolean.TRUE.equals(avail)) {
                    java.lang.reflect.Method createMethod = SpeechRecognizer.class.getMethod("createOnDeviceSpeechRecognizer", Context.class);
                    Object onDevice = createMethod.invoke(null, this);
                    if (onDevice instanceof SpeechRecognizer) {
                        return (SpeechRecognizer) onDevice;
                    }
                }
            } catch (Throwable ignored) {
            }
        }
        if (useSystemDefaultRecognizer) {
            return SpeechRecognizer.createSpeechRecognizer(this);
        }
        try {
            PackageManager pm = getPackageManager();
            List<ResolveInfo> services = pm.queryIntentServices(new Intent(RecognitionService.SERVICE_INTERFACE), 0);
            if (services != null && !services.isEmpty()) {
                // Prefer Google App first; avoid forcing com.google.android.as which often rejects background callers on Android 12-15
                String[] preferredPkgs = new String[]{
                    "com.google.android.googlequicksearchbox",
                    "com.google.android.tts"
                };
                for (String prefPkg : preferredPkgs) {
                    for (ResolveInfo ri : services) {
                        if (ri != null && ri.serviceInfo != null && prefPkg.equalsIgnoreCase(ri.serviceInfo.packageName)) {
                            return SpeechRecognizer.createSpeechRecognizer(this, new ComponentName(ri.serviceInfo.packageName, ri.serviceInfo.name));
                        }
                    }
                }
            }
        } catch (Throwable ignored) {
        }
        return SpeechRecognizer.createSpeechRecognizer(this);
    }

    private void ensureSpeechRecognizer() {
        if (speechRecognizer != null) return;
        if (!SpeechRecognizer.isRecognitionAvailable(this)) return;

        String recLocale = resolveRecognizerLocale();
        speechRecognizer = createBestSpeechRecognizer();
        recognizerIntent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        recognizerIntent.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, getPackageName());
        recognizerIntent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        recognizerIntent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, recLocale);
        recognizerIntent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, recLocale);
        recognizerIntent.putExtra("android.speech.extra.EXTRA_ADDITIONAL_LANGUAGES", new String[]{"hi-IN", "en-IN", "en-US"});
        recognizerIntent.putExtra("android.speech.extra.MASK_OFFENSIVE_WORDS", false);
        recognizerIntent.putExtra(RecognizerIntent.EXTRA_ONLY_RETURN_LANGUAGE_PREFERENCE, false);
        recognizerIntent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
        recognizerIntent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 5);
        recognizerIntent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 1200L);
        recognizerIntent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 850L);
        recognizerIntent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_MINIMUM_LENGTH_MILLIS, 900L);
        if (preferOfflineSpeech || !JarvisCommandHelper.isNetworkAvailable(this)) {
            recognizerIntent.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true);
        } else {
            recognizerIntent.removeExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE);
        }

        speechRecognizer.setRecognitionListener(new RecognitionListener() {
            @Override
            public void onReadyForSpeech(Bundle params) {
                recognizerStarting = false;
                recognizerActive = true;
                consecutiveErrors = 0;
                bgSpeechFailStreak = 0;
                lastWorkingRecognizerWasDefault = useSystemDefaultRecognizer;
                if (JarvisCommandHelper.isNetworkAvailable(JarvisBackgroundService.this)) {
                    preferOfflineSpeech = false;
                }
                lastPartialTranscript = "";
                if (restoreBeepVolRunnable != null) {
                    mainHandler.removeCallbacks(restoreBeepVolRunnable);
                    restoreBeepVolRunnable = null;
                }
                // Delay unmute slightly so MIUI/Redmi recognizer start chimes are completely silenced
                if (mutedSystemForBeep && mainHandler != null) {
                    restoreBeepVolRunnable = () -> silenceRecognizerBeep(false);
                    mainHandler.postDelayed(restoreBeepVolRunnable, 380L);
                }
                if (!hasBroadcastInitialState || !lastBroadcastListening) {
                    broadcastState(true);
                }
            }

            @Override
            public void onBeginningOfSpeech() {}

            @Override
            public void onRmsChanged(float rmsdB) {}

            @Override
            public void onBufferReceived(byte[] buffer) {}

            @Override
            public void onEndOfSpeech() {
                recognizerActive = false;
                if (mutedSystemForBeep && mainHandler != null) {
                    if (restoreBeepVolRunnable != null) {
                        mainHandler.removeCallbacks(restoreBeepVolRunnable);
                    }
                    restoreBeepVolRunnable = () -> silenceRecognizerBeep(false);
                    mainHandler.postDelayed(restoreBeepVolRunnable, 300L);
                }
            }

            @Override
            public void onError(int error) {
                recognizerStarting = false;
                recognizerActive = false;
                if ((error == SpeechRecognizer.ERROR_NO_MATCH || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT)
                        && !lastPartialTranscript.isEmpty()) {
                    String rescued = lastPartialTranscript;
                    lastPartialTranscript = "";
                    if (isTtsSpeaking) {
                        if (allowBargeInStopDuringTts && isBargeInStopPhrase(rescued)) {
                            stopAllSpeechAndActions(true, true);
                        } else if (isWakePromptSpeaking) {
                            handleRecognizedPhrase(rescued, true);
                        }
                    } else {
                        handleRecognizedPhrase(rescued, true);
                    }
                } else {
                    lastPartialTranscript = "";
                }

                if (error == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS) {
                    bgSpeechFailStreak++;
                    if (alwaysOnWakeWord && listeningDesired && hasMicPermission()) {
                        if (bgSpeechFailStreak <= 1) {
                            useSystemDefaultRecognizer = !useSystemDefaultRecognizer;
                            resetRecognizerInstance();
                            scheduleRecognizerRestart(220L);
                            return;
                        }
                        speechRecognizerFailFallbackUntilMs = System.currentTimeMillis() + 6000L;
                        silenceRecognizerBeep(false);
                        mainHandler.postDelayed(() -> syncListeningPipeline(), 150L);
                        return;
                    }
                    silenceRecognizerBeep(false);
                    if (!hasMicPermission() || !listeningDesired) {
                        broadcastState(false);
                    }
                    return;
                }
                if (shouldListenNow()) {
                    boolean isTimeoutOrNoMatch =
                        error == SpeechRecognizer.ERROR_NO_MATCH ||
                        error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT;
                    boolean isNetworkSpeechErr =
                        error == SpeechRecognizer.ERROR_NETWORK ||
                        error == SpeechRecognizer.ERROR_NETWORK_TIMEOUT ||
                        error == SpeechRecognizer.ERROR_SERVER;
                    if (isNetworkSpeechErr) {
                        // Only switch to on-device if network is genuinely offline; avoids Samsung deaf-lock
                        preferOfflineSpeech = !JarvisCommandHelper.isNetworkAvailable(JarvisBackgroundService.this);
                    }
                    long now = System.currentTimeMillis();
                    boolean inActiveCmdWindow = isActivityVisible || (now < manualWindowUntilMs) || (now < bgCommandWindowUntil);
                    boolean needsReset =
                        isNetworkSpeechErr ||
                        error == SpeechRecognizer.ERROR_RECOGNIZER_BUSY ||
                        error == SpeechRecognizer.ERROR_CLIENT ||
                        error == SpeechRecognizer.ERROR_AUDIO ||
                        error == 13 ||
                        error == 12 ||
                        error == 11;
                    if (needsReset) {
                        // Always alternate between Samsung default & Google App recognizer so a broken provider never deaf-locks Jarvis
                        if (error == 13 || error == 12 || error == 11 || error == SpeechRecognizer.ERROR_CLIENT || error == SpeechRecognizer.ERROR_RECOGNIZER_BUSY || error == SpeechRecognizer.ERROR_SERVER) {
                            preferOfflineSpeech = false;
                            useSystemDefaultRecognizer = !useSystemDefaultRecognizer;
                        } else if (!isNetworkSpeechErr && !inActiveCmdWindow) {
                            useSystemDefaultRecognizer = !useSystemDefaultRecognizer;
                        }
                        resetRecognizerInstance();
                        if (!isActivityVisible && !isNetworkSpeechErr && !inActiveCmdWindow) {
                            bgSpeechFailStreak++;
                            if (bgSpeechFailStreak >= 4) {
                                preferOfflineSpeech = false;
                                useSystemDefaultRecognizer = !useSystemDefaultRecognizer;
                                speechRecognizerFailFallbackUntilMs = System.currentTimeMillis() + 5000L;
                                silenceRecognizerBeep(false);
                                mainHandler.postDelayed(() -> syncListeningPipeline(), 260L);
                                return;
                            }
                        } else {
                            bgSpeechFailStreak = 0;
                        }
                    } else {
                        bgSpeechFailStreak = 0;
                    }
                    boolean mediaPlaying = hasExternalMediaPlaybackActive((AudioManager) getSystemService(AUDIO_SERVICE));
                    boolean weJustPausedMedia = wePausedMediaForCommandAtMs > 0L && (now - wePausedMediaForCommandAtMs) < 5500L;
                    boolean mediaPlayingOrRecent = !weJustPausedMedia && (mediaPlaying || (lastMediaActiveMs > 0L && (now - lastMediaActiveMs) < 6000L));
                    boolean directBgMode = !inActiveCmdWindow && shouldUseDirectRecognizer();
                    boolean allowOneHotRetry = isTimeoutOrNoMatch
                        && (!mediaPlayingOrRecent || weJustPausedMedia)
                        && !vadWakeMatchedInWindow
                        && vadHotRetryCount < 3
                        && (now - vadTriggeredAtMs) < 14000L;
                    boolean keepHot = inActiveCmdWindow
                        || directBgMode
                        || (isTtsSpeaking && allowBargeInStopDuringTts)
                        || allowOneHotRetry;
                    if (keepHot) {
                        if (allowOneHotRetry) {
                            vadHotRetryCount++;
                        }
                        if (!isTtsSpeaking && !mediaPlayingOrRecent && (now - manualWindowSetAtMs) > 2000L) {
                            silenceBeepTemporarily(directBgMode ? 480L : 360L);
                        } else {
                            silenceRecognizerBeep(false);
                        }
                        if (isTtsSpeaking && !allowBargeInStopDuringTts) {
                            // Let TTS UtteranceProgressListener.onDone start the command recognizer cleanly after prompt ends
                            return;
                        }
                        if (isTimeoutOrNoMatch || inActiveCmdWindow) {
                            consecutiveErrors = 0;
                            long restartDelay = isTtsSpeaking ? 480L : (inActiveCmdWindow ? 380L : (directBgMode ? 520L : 420L));
                            scheduleRecognizerRestart(restartDelay);
                        } else {
                            consecutiveErrors = Math.min(consecutiveErrors + 1, 6);
                            scheduleRecognizerRestart(Math.min(6000L, Math.max(900L, consecutiveErrors * 1000L)));
                        }
                    } else {
                        silenceRecognizerBeep(false);
                        // Give Samsung MediaTek HAL 280ms to fully release SpeechRecognizer before reopening AudioRecord
                        long retrySyncMs = isTimeoutOrNoMatch ? 280L : 850L;
                        if (mediaPlayingOrRecent && !vadWakeMatchedInWindow) {
                            mediaFalseTriggerLevel = Math.min(2, mediaFalseTriggerLevel + 1);
                            long coolMs = 1600L + (mediaFalseTriggerLevel * 500L);
                            postFalseMediaCooldownUntilMs = now + coolMs;
                            retrySyncMs = coolMs + 60L;
                            resetRecognizerInstance();
                        }
                        activeSpeechWindowUntilMs = 0L;
                        consecutiveErrors = 0;
                        mainHandler.postDelayed(() -> syncListeningPipeline(), retrySyncMs);
                    }
                } else if (!listeningDesired || !hasMicPermission()) {
                    silenceRecognizerBeep(false);
                    broadcastState(false);
                } else {
                    pauseRecognizerForMedia();
                    promoteForegroundNotification();
                }
            }

            @Override
            public void onResults(Bundle results) {
                recognizerStarting = false;
                recognizerActive = false;
                consecutiveErrors = 0;
                bgSpeechFailStreak = 0;
                ArrayList<String> matches = results != null
                    ? results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                    : null;
                if (isTtsSpeaking && allowBargeInStopDuringTts && containsBargeInStopMatch(matches)) {
                    lastPartialTranscript = "";
                    stopAllSpeechAndActions(true, true);
                    return;
                }
                String text = pickBestWakeMatch(matches);
                if (text.isEmpty()) text = lastPartialTranscript;
                lastPartialTranscript = "";
                if (text != null && !text.trim().isEmpty()) {
                    handleRecognizedPhrase(text, true);
                }
                if (shouldListenNow()) {
                    long now = System.currentTimeMillis();
                    boolean mediaPlaying = hasExternalMediaPlaybackActive((AudioManager) getSystemService(AUDIO_SERVICE));
                    boolean mediaPlayingOrRecent = mediaPlaying || (lastMediaActiveMs > 0L && (now - lastMediaActiveMs) < 6000L);
                    boolean inActiveCmd = isActivityVisible || (now < bgCommandWindowUntil) || (now < manualWindowUntilMs);
                    boolean directBgMode = !inActiveCmd && shouldUseDirectRecognizer();
                    boolean keepHot = inActiveCmd
                        || directBgMode
                        || (isTtsSpeaking && allowBargeInStopDuringTts);
                    if (keepHot) {
                        if (isTtsSpeaking && !allowBargeInStopDuringTts) {
                            silenceRecognizerBeep(false);
                            // Wait for UtteranceProgressListener.onDone("jarvis-wake-prompt") to launch the command listener
                            return;
                        }
                        if (!isTtsSpeaking && !mediaPlayingOrRecent && (now - manualWindowSetAtMs) > 2000L) {
                            silenceBeepTemporarily(directBgMode ? 480L : 360L);
                        } else {
                            silenceRecognizerBeep(false);
                        }
                        scheduleRecognizerRestart(isTtsSpeaking ? 450L : (inActiveCmd ? 380L : 520L));
                    } else {
                        silenceRecognizerBeep(false);
                        long retrySyncMs = 280L;
                        if (mediaPlayingOrRecent && !vadWakeMatchedInWindow) {
                            mediaFalseTriggerLevel = Math.min(2, mediaFalseTriggerLevel + 1);
                            long coolMs = 1600L + (mediaFalseTriggerLevel * 500L);
                            postFalseMediaCooldownUntilMs = now + coolMs;
                            retrySyncMs = coolMs + 60L;
                            resetRecognizerInstance();
                        }
                        activeSpeechWindowUntilMs = 0L;
                        mainHandler.postDelayed(() -> syncListeningPipeline(), retrySyncMs);
                    }
                } else {
                    pauseRecognizerForMedia();
                    promoteForegroundNotification();
                }
            }

            @Override
            public void onPartialResults(Bundle partialResults) {
                ArrayList<String> matches = partialResults != null
                    ? partialResults.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                    : null;
                if (isTtsSpeaking && allowBargeInStopDuringTts && containsBargeInStopMatch(matches)) {
                    lastPartialTranscript = "";
                    stopAllSpeechAndActions(true, true);
                    return;
                }
                String text = pickBestWakeMatch(matches);
                if (text != null && !text.trim().isEmpty()) {
                    lastPartialTranscript = text;
                    handleRecognizedPhrase(text, false);
                }
            }

            @Override
            public void onEvent(int eventType, Bundle params) {}
        });
    }

    private boolean containsBargeInStopMatch(ArrayList<String> matches) {
        if (matches == null || matches.isEmpty()) return false;
        for (String m : matches) {
            if (isBargeInStopPhrase(m)) {
                return true;
            }
        }
        return false;
    }

    private String pickBestWakeMatch(ArrayList<String> matches) {
        if (matches == null || matches.isEmpty()) return "";
        for (String m : matches) {
            if (m != null && !m.trim().isEmpty() && containsWakeWord(m)) {
                return m.trim();
            }
        }
        // Prefer any hypothesis containing a crisp actionable command over random phonetic noise
        for (String m : matches) {
            if (m == null) continue;
            String ml = m.toLowerCase(Locale.ROOT);
            if (ml.matches(".*\\\\b(play|song|gaana|gana|spotify|youtube|whatsapp|call|dial|unlock|lock|open|launch|timer|alarm|scan|battery|storage|ram|habit|pattern)\\\\b.*")
                || m.contains("गाना") || m.contains("प्ले") || m.contains("कॉल") || m.contains("व्हाट्सएप") || m.contains("खोलो") || m.contains("अनलॉक")) {
                return m.trim();
            }
        }
        String first = matches.get(0);
        return first != null ? first.trim() : "";
    }

    private boolean isIncompleteTrailingPhrase(String text) {
        if (text == null) return true;
        String clean = text.toLowerCase(Locale.ROOT).replaceAll("[?।!.,]+$", "").trim();
        if (clean.isEmpty()) return true;
        String[] words = clean.split("\\\\s+");
        if (words.length <= 2 && words[0].matches("^(?:what|who|where|when|why|how|which|tell|send|call|open|play|search|my|your|set|turn|enable|define|explain|क्या|कौन|कहाँ|कब|क्यों|कैसे|मेरा|मेरी|भेजो|खोलो)$")) {
            return true;
        }
        String last = words[words.length - 1];
        return last.matches("^(?:is|are|was|were|am|the|a|an|my|your|our|their|his|her|to|for|from|with|on|in|at|of|that|ki|ko|ka|ke|se|me|mein|and|or|saying|hai|hain|का|की|के|को|से|में|पर|कि)$");
    }

    private boolean isBargeInStopPhrase(String text) {
        if (text == null) return false;
        String strippedWake = stripWakeWordsLoop(text);
        String trimmedRaw = !strippedWake.isEmpty() ? strippedWake.trim() : text.trim();
        String clean = trimmedRaw.toLowerCase(Locale.ROOT).replaceAll("[.,!?।]+", " ").replaceAll("\\\\s+", " ").trim();
        if (clean.isEmpty()) return false;
        String[] words = clean.split(" ");
        if (words.length <= 4) {
            if (!lastSpokenTextLower.isEmpty() && lastSpokenTextLower.contains(clean) && words.length >= 2) {
                return false;
            }
            if (clean.matches("^(?:(?:hey|hay|he|ok|okay|yes|hi|haan|ha|listen)[\\\\s,]+)?(?:jarvis[\\\\s,]+)?(?:stop(?:\\\\s+please|\\\\s+it|\\\\s+now|\\\\s+speaking|\\\\s+talking)?|please\\\\s+stop|shut\\\\s*up|be\\\\s+quiet|quiet|cancel|enough|stop\\\\s+jarvis)$")
                || clean.matches("^(?:(?:hey|hay|he|ok|okay|yes|hi|haan|ha|listen|हे|ओके|यस|हाँ|हां|सुनो)[\\\\s,]+)?(?:जार्विस[\\\\s,]+|jarvis[\\\\s,]+)?(?:ruko|ruk\\\\s*jao|bas|bas\\\\s*karo|chup|band\\\\s*karo|stop\\\\s*karo)$")
                || trimmedRaw.matches("^(?:(?:हे|ओके|यस|हाँ|हां|सुनो)[\\\\s,]+)?(?:जार्विस[\\\\s,]+)?(?:स्टॉप|रुको|रुक\\\\s*जाओ|बस|बस\\\\s*करो|चुप|चुप\\\\s*हो\\\\s*जाओ|बंद\\\\s*करो)(?:\\\\s+प्लीज)?$")) {
                if (words.length == 1 && clean.matches("^(?:stop|cancel|quiet|enough|bas)$") && !lastSpokenTextLower.isEmpty()) {
                    if (lastSpokenTextLower.matches(".*\\\\b" + Pattern.quote(clean) + "\\\\b.*")) {
                        return false;
                    }
                }
                return true;
            }
            return false;
        }

        String tail2 = words[words.length - 2] + " " + words[words.length - 1];
        String tail3 = words[words.length - 3] + " " + tail2;
        if (tail2.matches("^(?:stop\\\\s+please|please\\\\s+stop|stop\\\\s+it|stop\\\\s+now|stop\\\\s+speaking|stop\\\\s+talking|shut\\\\s*up|be\\\\s+quiet|jarvis\\\\s+stop|ruk\\\\s*jao|bas\\\\s*karo|band\\\\s*karo|stop\\\\s*karo|रुक\\\\s*जाओ|बस\\\\s*करो|बंद\\\\s*करो|स्टॉप\\\\s*प्लीज|प्लीज\\\\s*स्टॉप)$")
            || tail3.matches("^(?:(?:hey|ok|okay|yes|hi|haan)\\\\s+)?jarvis\\\\s+stop(?:\\\\s+please)?$")) {
            return true;
        }
        if (words.length <= 5) {
            String lastWord = words[words.length - 1];
            if (lastWord.matches("^(?:stop|ruko|chup|स्टॉप|रुको|चुप)$")) {
                if ("stop".equals(lastWord) && !lastSpokenTextLower.isEmpty() && lastSpokenTextLower.matches(".*\\\\bstop\\\\b.*")) {
                    return false;
                }
                return true;
            }
        }
        return false;
    }

    private static String normalizeForEcho(String s) {
        if (s == null) return "";
        return s.toLowerCase(Locale.ROOT)
            .replaceAll("[.,!?।\\'~:;()\\"-]+", " ")
            .replaceAll("\\\\s+", " ")
            .trim();
    }

    private boolean isSelfEchoOrAckNoise(String candidate) {
        String normCand = normalizeForEcho(candidate);
        if (normCand.length() < 2) return true;
        if (normCand.matches("^(?:yes\\\\s*sir|ji\\\\s*sir|ok\\\\s*sir|haan\\\\s*sir|sir|जी\\\\s*सर|हाँ\\\\s*सर)(?:\\\\s+(?:yes\\\\s*sir|ji\\\\s*sir|ok\\\\s*sir|haan\\\\s*sir|sir|जी\\\\s*सर|हाँ\\\\s*सर))*$")) {
            return true;
        }
        String normSpoken = normalizeForEcho(lastSpokenTextLower);
        if (normSpoken.isEmpty()) return false;
        if (normSpoken.contains(normCand)) return true;

        String[] words = normCand.split(" ");
        int valid = 0;
        int matched = 0;
        for (String w : words) {
            if (w.length() < 2) continue;
            valid++;
            if (normSpoken.matches(".*\\\\b" + Pattern.quote(w) + "\\\\b.*")) {
                matched++;
            }
        }
        long now = System.currentTimeMillis();
        return valid > 0 && ((double) matched / valid) >= 0.6 && (isTtsSpeaking || (now - lastTtsEndMs) < 1650L);
    }

    private String stripEchoedWakeAckPrefix(String text) {
        if (text == null) return "";
        String clean = text.trim();
        long now = System.currentTimeMillis();
        boolean recentWakeAck = isWakePromptSpeaking || (lastWakePromptEndMs > 0L && (now - lastWakePromptEndMs) < 1700L);
        if (!recentWakeAck) return clean;
        return clean.replaceFirst("(?i)^(?:(?:yes[\\\\s,]*sir|ji[\\\\s,]*sir|ok[\\\\s,]*sir|हाँ[\\\\s,]*सर|जी[\\\\s,]*सर)[\\\\s,!.?-]*)+", "").trim();
    }

    private boolean isOverheardChatterFragment(String text) {
        String norm = normalizeForEcho(text);
        if (norm.isEmpty()) return true;
        String[] words = norm.split(" ");
        if (words.length <= 4 && !text.trim().endsWith("?") && !text.trim().endsWith("？")) {
            if (norm.matches("^(?:is|are|was|were|am|it|this|that|there|here)\\\\s+(?:the|a|an|my|this|that)\\\\s+[a-z]{2,14}(?:\\\\s+[a-z]{2,12})?$")) {
                return true;
            }
        }
        if (words.length <= 3 && words[0].matches("^(?:and|or|but|so|to|for|of|in|on|at|with|from|the|a|an|aur|ki|ka|ke|ko|me|mein|se|hai|hain)$")) {
            return true;
        }
        return false;
    }

    private long computeBgInterimDebounceMs(String cleanCmd) {
        if (cleanCmd == null || cleanCmd.trim().isEmpty()) return 820L;
        String lower = cleanCmd.toLowerCase(Locale.ROOT).trim();
        if (isBargeInStopPhrase(cleanCmd)) return 120L;
        if (isIncompleteTrailingPhrase(cleanCmd)) return 1500L;
        if (lower.matches("^(?:hey\\\\s+|ok\\\\s+|okay\\\\s+)?(?:jarvis\\\\s+)?(?:play|baja|bajao|chalao|lagao|sunao)(?:\\\\s+(?:a|the|song|songs|gaana|gana|music))?$")) {
            return 1450L;
        }
        String[] words = lower.split("\\\\s+");
        boolean isLongOrMultiClause = words.length >= 4
            || lower.contains("play")
            || lower.contains("song")
            || lower.contains("gaana")
            || lower.contains("gana")
            || lower.contains("chalao")
            || lower.contains("bajao")
            || lower.contains("sunao")
            || lower.contains("comment")
            || lower.contains("search")
            || lower.contains("find")
            || lower.contains("message")
            || lower.contains("send")
            || lower.contains("bhej")
            || lower.contains("whatsapp")
            || lower.contains("instagram")
            || lower.contains("youtube")
            || lower.contains("spotify")
            || lower.contains("call")
            || lower.contains("open")
            || lower.contains("khol")
            || lower.contains("what")
            || lower.contains("who")
            || lower.contains("how")
            || lower.contains("why")
            || lower.contains("when")
            || lower.contains("where")
            || lower.contains("tell")
            || lower.contains("explain")
            || lower.contains("batao")
            || lower.contains("kaise")
            || lower.contains("kyun")
            || lower.contains("kaun")
            || lower.contains("kahan")
            || lower.contains("kya")
            || lower.contains("naha")
            || lower.contains("bath")
            || lower.contains("busy")
            || lower.contains("translate")
            || lower.contains("screen")
            || lower.contains("movie")
            || lower.contains("timer")
            || lower.contains("alarm")
            || lower.contains("selfie")
            || lower.contains("camera")
            || lower.contains("download")
            || cleanCmd.contains("सर्च")
            || cleanCmd.contains("मैसेज")
            || cleanCmd.contains("भेजो")
            || cleanCmd.contains("ट्रांसलेट")
            || cleanCmd.contains("डाउनलोड")
            || cleanCmd.contains("गाना")
            || cleanCmd.contains("सॉन्ग")
            || cleanCmd.contains("कमेंट")
            || cleanCmd.contains("बताओ");
        return isLongOrMultiClause ? 950L : 780L;
    }

    private boolean isIntentionalFollowUpCommand(String cleanCmd) {
        if (cleanCmd == null) return false;
        String trimmed = cleanCmd.trim();
        if (trimmed.length() < 2) return false;
        String lower = normalizeForEcho(trimmed);
        if (lower.length() < 2) return false;
        if (isBargeInStopPhrase(trimmed)) return true;
        if (lower.matches("^(?:haan|ha|han|ok|okay|theek\\\\s+hai|thik\\\\s+hai|acha|accha|achha|hmm+|hm+|oh+|bhai|bro|yaar|arre|arey|haan\\\\s+bhai|ha\\\\s+bhai|haan\\\\s+yaar|theek\\\\s+hai\\\\s+bhai|kya\\\\s+hua|kuch\\\\s+nahi|nothing|never\\\\s+mind|no\\\\s+thanks|chhod|jane\\\\s+do|ruk|ruko\\\\s+ek\\\\s+second|ek\\\\s+minute|wait)$")
            || trimmed.matches("^(?:हाँ|हां|अच्छा|ठीक\\\\s+है|हूँ|भाई|यार|रुक|कुछ\\\\s+नहीं)$")) {
            return false;
        }
        if (isOverheardChatterFragment(trimmed)) {
            return false;
        }
        return !isIncompleteTrailingPhrase(trimmed) || lower.split(" ").length >= 2;
    }

    private void handleRecognizedPhrase(String text, boolean isFinal) {
        if (text == null || text.trim().isEmpty()) return;

        String effectiveText = stripEchoedWakeAckPrefix(text);
        if (effectiveText.isEmpty()) {
            return;
        }

        if (isTtsSpeaking) {
            if (allowBargeInStopDuringTts && isBargeInStopPhrase(effectiveText)) {
                stopAllSpeechAndActions(true, true);
                return;
            }
            if (!allowBargeInStopDuringTts && !isWakePromptSpeaking) {
                return;
            }
            boolean isSelfEcho = isSelfEchoOrAckNoise(effectiveText);
            if (isSelfEcho) {
                return;
            }
            if (isWakePromptSpeaking && (containsWakeWord(effectiveText) || (isFinal && normalizeForEcho(effectiveText).split(" ").length >= 2))) {
                stopTtsOnlyForNewCommand();
            } else if (containsWakeWord(effectiveText)) {
                stopTtsOnlyForNewCommand();
            } else {
                return;
            }
        }

        long now = System.currentTimeMillis();
        boolean hasWake = containsWakeWord(effectiveText);
        if (!hasWake && (now - lastTtsEndMs) < 1650L && isSelfEchoOrAckNoise(effectiveText)) {
            return;
        }

        if (isActivityVisible) {
            Intent b = new Intent(BROADCAST_SPEECH_EVENT);
            b.setPackage(getPackageName());
            b.putExtra("type", "result");
            b.putExtra("isFinal", isFinal);
            b.putExtra("transcript", effectiveText);
            sendBroadcast(b);
            return;
        }

        boolean windowOpen = bgCommandWindowUntil > 0 && now < bgCommandWindowUntil;
        boolean followUpActive = windowOpen && isFollowUpWindow;

        if (!alwaysOnWakeWord) return;
        if (!hasWake && !windowOpen) return;
        if (hasWake) {
            vadWakeMatchedInWindow = true;
            mediaFalseTriggerLevel = 0;
            pauseExternalMediaForJarvisCommand();
        }

        String cleanCmd = stripWakeWordsLoop(effectiveText);

        if (!hasWake && isOverheardChatterFragment(cleanCmd)) {
            if (isFinal) {
                lastPartialTranscript = "";
            }
            return;
        }

        if (!hasWake && followUpActive && !isIntentionalFollowUpCommand(cleanCmd)) {
            if (isFinal) {
                lastPartialTranscript = "";
            }
            return;
        }

        if (cleanCmd.isEmpty() && hasWake) {
            if (isBargeInStopPhrase(effectiveText)) {
                stopAllSpeechAndActions(true, true);
                return;
            }
            if (partialCommitRunnable != null) {
                mainHandler.removeCallbacks(partialCommitRunnable);
                partialCommitRunnable = null;
            }
            isFollowUpWindow = false;
            boolean isHindiPref = recognitionLang != null && recognitionLang.toLowerCase(Locale.ROOT).startsWith("hi");
            String promptText = isHindiPref ? "जी सर!" : "Yes, Sir.";
            float promptRate = 1.04f;

            // Anyone may wake Jarvis & ask info/play songs even on lock screen; owner voice is enforced ONLY for lock/unlock phone
            boolean ownerShieldActive = false;
            boolean ownerVerified = true;

            android.app.KeyguardManager kmWake = (android.app.KeyguardManager) getSystemService(KEYGUARD_SERVICE);
            boolean phoneLockedWake = (kmWake != null && kmWake.isKeyguardLocked());
            JarvisCommandHelper.wakeScreenBriefly(this, 8000L);
            if (JarvisFloatingOrb.canAttachOverlay(this)) {
                showOrbIfChanged(ownerVerified ? promptText : "Confirming Owner Voice...", true);
            } else if (!phoneLockedWake) {
                wakeMainActivityFromBackground("");
            }
            if (!isFinal) {
                if (ownerShieldActive && !ownerVerified) {
                    return;
                }
                if (wakeAckRunnable == null) {
                    wakeAckRunnable = () -> {
                        wakeAckRunnable = null;
                        long t = System.currentTimeMillis();
                        if (!isActivityVisible && !isTtsSpeaking && (t - lastWakeLaunchMs > 750L)) {
                            lastWakeLaunchMs = t;
                            lastPartialTranscript = "";
                            bgCommandWindowUntil = t + 14000L;
                            acquireTempWakeLock(8000L);
                            JarvisCommandHelper.wakeScreenBriefly(this, 8000L);
                            if (JarvisFloatingOrb.canAttachOverlay(this)) {
                                showOrbIfChanged(promptText, true);
                            } else if (!phoneLockedWake) {
                                wakeMainActivityFromBackground("");
                            }
                            speakInBackground(promptText, promptRate, true);
                        }
                    };
                    mainHandler.postDelayed(wakeAckRunnable, 35L);
                }
                return;
            }
            if (wakeAckRunnable != null) {
                mainHandler.removeCallbacks(wakeAckRunnable);
                wakeAckRunnable = null;
            }
            if (ownerShieldActive && !ownerVerified) {
                if (now - lastWakeLaunchMs > 900L) {
                    lastWakeLaunchMs = now;
                    lastPartialTranscript = "";
                    acquireTempWakeLock(9000L);
                    speakInBackground(isHindiPref ? "बॉस की आवाज़ कन्फर्म करें।" : "Confirm voice, Sir.", 1.08f, false);
                    mainHandler.postDelayed(() -> JarvisVoiceAuth.verifyOwnerVoiceAsync(this, (matched, score, reason) -> {
                        if (matched) {
                            JarvisVoiceAuth.markOwnerVerifiedNow();
                            bgCommandWindowUntil = System.currentTimeMillis() + 14000L;
                            showOrbIfChanged(promptText, true);
                            speakInBackground(promptText, promptRate, true);
                        } else {
                            bgCommandWindowUntil = 0L;
                            showOrbIfChanged("Owner did not match", false);
                            speakInBackground(
                                isHindiPref ? "ओनर की आवाज मैच नहीं हुई।" : "Owner voice did not match.",
                                1.04f,
                                false
                            );
                        }
                    }), 850L);
                }
                return;
            }
            if (now - lastWakeLaunchMs > 750L) {
                lastWakeLaunchMs = now;
                lastPartialTranscript = "";
                bgCommandWindowUntil = now + 14000L;
                acquireTempWakeLock(8000L);
                JarvisCommandHelper.wakeScreenBriefly(this, 8000L);
                if (JarvisFloatingOrb.canAttachOverlay(this)) {
                    showOrbIfChanged(promptText, true);
                } else if (!phoneLockedWake) {
                    wakeMainActivityFromBackground("");
                }
                speakInBackground(promptText, promptRate, true);
            }
            return;
        }

        if (wakeAckRunnable != null) {
            mainHandler.removeCallbacks(wakeAckRunnable);
            wakeAckRunnable = null;
        }

        if (!isFinal) {
            if (cleanCmd.length() >= 3) {
                bgCommandWindowUntil = Math.max(bgCommandWindowUntil, now + 8000L);
                showOrbIfChanged(cleanCmd, true);
                if (partialCommitRunnable != null) {
                    mainHandler.removeCallbacks(partialCommitRunnable);
                }
                final String candidateCmd = cleanCmd;
                long debounceMs = computeBgInterimDebounceMs(candidateCmd);
                partialCommitRunnable = () -> {
                    if (!isActivityVisible && (!isTtsSpeaking || isWakePromptSpeaking)) {
                        commitBackgroundCommand(candidateCmd);
                    }
                };
                mainHandler.postDelayed(partialCommitRunnable, debounceMs);
            }
            return;
        }

        if (partialCommitRunnable != null) {
            mainHandler.removeCallbacks(partialCommitRunnable);
            partialCommitRunnable = null;
        }
        commitBackgroundCommand(cleanCmd);
    }

    private void commitBackgroundCommand(String cleanCmd) {
        if (cleanCmd == null || cleanCmd.trim().isEmpty()) return;
        isFollowUpWindow = false;
        long now = System.currentTimeMillis();
        String norm = cleanCmd.toLowerCase(Locale.ROOT).replaceAll("\\\\s+", " ").trim();
        if (norm.equals(lastBgTranscript) && (now - lastBgTranscriptMs) < 2800L) {
            return;
        }
        lastBgTranscript = norm;
        lastBgTranscriptMs = now;
        lastPartialTranscript = "";
        bgCommandWindowUntil = now + 14000L;
        acquireTempWakeLock(14000L);
        showOrbIfChanged(cleanCmd, true);

        if (isBargeInStopPhrase(cleanCmd)) {
            stopAllSpeechAndActions(true, true);
            return;
        }

        // Owner voice verification is strictly enforced ONLY inside lock/unlock phone handlers below.
        processBackgroundCommandAutonomously(cleanCmd);
    }

    private boolean isDefaultJarvisWakeConfigured() {
        if (wakeAliases == null || wakeAliases.isEmpty()) return true;
        for (String a : wakeAliases) {
            if (a != null && a.toLowerCase(Locale.ROOT).contains("jarvis")) {
                return true;
            }
        }
        return false;
    }

    private String buildWakeAlternationRegex() {
        Set<String> all = new LinkedHashSet<>();
        if (wakeAliases != null) {
            all.addAll(wakeAliases);
        }
        if (isDefaultJarvisWakeConfigured()) {
            String[] builtIns = new String[]{
                "jarvis", "jarvish", "jarvesh", "jarvis's", "jarvas", "jarvice",
                "jarves", "jarviz", "javis", "jervis", "charvis", "jarwis",
                "sarvis", "chavis", "harvis", "garvis", "marvis", "parvis",
                "jarvisss", "jar vs", "jar-vs", "jar vis", "jar wis",
                "जार्विस", "जारविस", "जारवीस", "जर्विस", "जरविस", "जरवीस", "जार्विश", "जारवेश", "जॉर्विस",
                "जाविस", "जार्बिस", "जरबिस", "जावेस", "जार्वेस", "जा विस", "जार विस"
            };
            for (String b : builtIns) all.add(b);
        }
        List<String> sorted = new ArrayList<>(all);
        sorted.sort((a, b) -> Integer.compare(b.length(), a.length()));
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < sorted.size(); i++) {
            if (i > 0) sb.append("|");
            sb.append(Pattern.quote(sorted.get(i)));
        }
        return sb.toString();
    }

    private String stripWakeWordsLoop(String text) {
        String out = text == null ? "" : text.trim();
        if (out.isEmpty()) return "";
        String lower = out.toLowerCase(Locale.ROOT);
        if (lower.matches("^(?:hey|hay|he|ey|a|o|ok|okay|yes|hi|hello|listen)[,\\\\s]+(?:youtube|yt|google|spotify|instagram|insta)\\\\b.*")
            || out.matches("^(?:हे|ऐ|ओ|ओके|यस|हाँ|हां|सुनो)[\\\\s,]+(?:youtube|यूट्यूब|google|गूगल|spotify|स्पॉटिफाई|instagram|इंस्टाग्राम|इंस्टा).*")) {
            return out.replaceFirst("^(?:hey|hay|he|ey|a|ok|okay|yes|hi|hello|listen|हे|ऐ|ओ|ओके|यस|हाँ|हां|सुनो)[,\\\\s]+", "").trim();
        }
        String aliasAlt = buildWakeAlternationRegex();
        Pattern wakeRe = Pattern.compile(
            "^(?:" + WAKE_PREFIX_PATTERN + "[,\\\\s:-]+)?(?:" + aliasAlt + "|sarvis|chavis|service|george|सर्विस)(?=$|[\\\\s,.;:!?\\'\\"()।-]|'s)(?:'s)?[,\\\\s:-]*",
            Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE
        );
        Pattern trailingWakeRe = Pattern.compile(
            "[,\\\\s:-]+(?:" + WAKE_PREFIX_PATTERN + "[,\\\\s:-]+)?(?:" + aliasAlt + "|sarvis|chavis|service|सर्विस)(?:'s)?[\\\\s,.;:!?\\'\\"()।-]*$",
            Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE
        );
        for (int i = 0; i < 4; i++) {
            String leadStripped = wakeRe.matcher(out).replaceFirst("").trim();
            String next = trailingWakeRe.matcher(leadStripped).replaceFirst("").trim();
            if (next.equals(out)) break;
            out = next;
        }
        return out;
    }

    private boolean isHindiOrHinglishSpeech(String cmd) {
        // Default spoken replies to warm natural English unless user explicitly switched language or asked for Hindi reply!
        if (recognitionLang != null && recognitionLang.toLowerCase(Locale.ROOT).startsWith("hi")) {
            return true;
        }
        String lower = cmd == null ? "" : cmd.toLowerCase(Locale.ROOT);
        return lower.matches(".*\\\\b(?:in\\\\s+hindi|hindi\\\\s+mein|hindi\\\\s+me|hindi\\\\s+jawab|speak\\\\s+hindi|reply\\\\s+in\\\\s+hindi)\\\\b.*")
            || (cmd != null && (cmd.contains("हिंदी में") || cmd.contains("हिन्दी में") || cmd.contains("हिंदी जवाब")));
    }

    private void processBackgroundCommandAutonomously(String cmd) {
        String lower = cmd.toLowerCase(Locale.ROOT).trim();
        boolean isHindi = isHindiOrHinglishSpeech(cmd);
        boolean isPrevTranslateReq = (lower.contains("previous") || lower.contains("last") || lower.contains("pichla") || lower.contains("pichli") || cmd.contains("पिछला") || cmd.contains("पिछली"))
            && (lower.contains("translate") || lower.contains("hindi") || lower.contains("english") || lower.contains("bolo") || lower.contains("batao") || cmd.contains("ट्रांसलेट") || cmd.contains("हिंदी") || cmd.contains("इंग्लिश"));
        if (!isPrevTranslateReq && !cmd.trim().isEmpty()) {
            lastUserCommandText = cmd.trim();
        }

        if (isBargeInStopPhrase(cmd)) {
            stopAllSpeechAndActions(true, true);
            return;
        }
        final int cmdGen = ++activeCommandGeneration;
        reopenFollowUpAfterTts = false;

        // 0. Save Device Lock PIN, User Name, Permissions, or Unlock Phone by Voice
        if (lower.matches(".*\\\\b(?:display\\\\s+over\\\\s+other\\\\s+apps|appear\\\\s+on\\\\s+top|draw\\\\s+over\\\\s+apps|overlay\\\\s+permission|floating\\\\s+overlay\\\\s+permission)\\\\b.*")
            || cmd.contains("डिस्प्ले ओवर अदर ऐप्स") || cmd.contains("ओवरले परमिशन")) {
            bgCommandWindowUntil = 0L;
            JarvisCommandHelper.openOverlaySettings(this);
            speakInBackground(isHindi ? "जी सर, डिस्प्ले ओवर अदर ऐप्स की परमिशन खोल रहा हूँ।" : "Yes sir, opening Display Over Other Apps permission for Jarvis.", 1.12f);
            return;
        }
        if (lower.matches(".*\\\\b(?:enable|open|turn\\\\s+on|allow)\\\\s+(?:whatsapp\\\\s+)?(?:auto[\\\\s-]?send|accessibility(?:\\\\s+service)?)\\\\b.*")
            || cmd.contains("ऑटो सेंड चालू") || cmd.contains("एक्सेसिबिलिटी परमिशन")) {
            bgCommandWindowUntil = 0L;
            JarvisCommandHelper.openAccessibilitySettings(this);
            speakInBackground(isHindi ? "जी सर, व्हाट्सएप ऑटो सेंड चालू करने के लिए एक्सेसिबिलिटी सेटिंग्स खोल रहा हूँ।" : "Yes sir, opening Accessibility settings to enable WhatsApp auto-send.", 1.12f);
            return;
        }
        Matcher nameSetMatcher = Pattern.compile("(?i)(?:remember\\\\s+(?:that\\\\s+)?)?(?:my\\\\s+name\\\\s+is|i\\\\s+am|call\\\\s+me|mera\\\\s+naam)\\\\s+([\\\\p{L}\\\\p{M}][\\\\p{L}\\\\p{M} '.-]{1,35}?)(?:\\\\s+hai)?[.!?]*$").matcher(cmd.trim());
        if (nameSetMatcher.find()) {
            String rawName = nameSetMatcher.group(1) != null ? nameSetMatcher.group(1).replaceAll("(?i)\\\\b(hai|sir|jarvis|please|now|is)\\\\b", "").trim() : "";
            if (rawName.length() >= 2 && !rawName.toLowerCase(Locale.ROOT).matches("^(?:hungry|tired|bored|sad|happy|fine|good|ok|okay|busy|kya|what|who)$")) {
                JarvisCommandHelper.saveUserName(this, rawName);
                reopenFollowUpAfterTts = true;
                speakInBackground(isHindi ? "जी सर " + rawName + ", मैंने आपका नाम याद रख लिया है।" : "Nice to meet you, " + rawName + "! I will remember your name.", 1.08f);
                return;
            }
        }
        Matcher familySaveMatcher = Pattern.compile("(?i)(?:my\\\\s+family\\\\s+(?:name\\\\s+)?is|mera\\\\s+(?:khandaan|khandan|parivar)\\\\s+|save\\\\s+family\\\\s+|मेरे\\\\s+(?:खानदान|परिवार)(?:\\\\s+का\\\\s+नाम)?\\\\s+)([\\\\p{L}\\\\p{M}][\\\\p{L}\\\\p{M} ,'.-]{1,60}?)(?:\\\\s+(?:hai|है|save\\\\s*karo|याद\\\\s*रखो))?[.!?]*$").matcher(cmd.trim());
        if (familySaveMatcher.find() && familySaveMatcher.group(1) != null) {
            String famVal = familySaveMatcher.group(1).replaceAll("(?i)\\\\b(?:hai|sir|jarvis|ka\\\\s+naam|naam)\\\\b", "").trim();
            if (famVal.length() >= 2) {
                try {
                    JSONObject prof = new JSONObject(JarvisCommandHelper.getOwnerProfileJson(this));
                    prof.put("familyName", famVal);
                    JarvisCommandHelper.saveOwnerProfileJson(this, prof.toString());
                    reopenFollowUpAfterTts = true;
                    speakInBackground(isHindi ? "जी सर, मैंने आपके खानदान और परिवार की जानकारी याद रख ली है: " + famVal + "।" : "Yes sir, I have remembered your family name: " + famVal + ".", 1.08f);
                    return;
                } catch (Exception ignored) {
                }
            }
        }
        Matcher pinSetMatcher = Pattern.compile("(?:lock\\\\s*(?:code|pin)|phone\\\\s*(?:ka\\\\s+)?lock|mera\\\\s*lock|लॉक|पिन).*?\\\\b(\\\\d{4,12})\\\\b|\\\\b(\\\\d{4,12})\\\\b.*?(?:lock\\\\s*(?:hai|rakh|set|save)|mera\\\\s*lock|लॉक|पिन)").matcher(cmd.toLowerCase(Locale.ROOT));
        if (pinSetMatcher.find()) {
            String pin = pinSetMatcher.group(1) != null ? pinSetMatcher.group(1) : pinSetMatcher.group(2);
            if (pin != null && pin.length() >= 4) {
                JarvisCommandHelper.saveDeviceLockPin(this, pin);
                reopenFollowUpAfterTts = true;
                speakInBackground(isHindi ? "जी सर, मैंने आपका फोन लॉक पिन सुरक्षित सेव कर लिया है।" : "Yes sir, I have saved your phone lock PIN on this device for voice unlock.", 1.12f);
                return;
            }
        }
        boolean isLockPhoneCmd = !lower.matches(".*\\\\b(unlock|khol|pin|password|passcode|setting|settings|battery|wifi|whatsapp|instagram|spotify|app)\\\\b.*")
            && !lower.matches(".*\\\\d{4,}.*")
            && !cmd.contains("अनलॉक") && !cmd.contains("खोल") && !cmd.contains("पिन") && !cmd.contains("पासवर्ड")
            && (lower.matches(".*\\\\b(?:lock\\\\s+(?:the\\\\s+|my\\\\s+)?(?:phone|screen|device|mobile)|(?:phone|screen|device|mobile)\\\\s+(?:ko\\\\s+)?lock(?:\\\\s+(?:karo|kar\\\\s*do|ho\\\\s*jao|hojao|karna|kardo|lagao|laga\\\\s*do))?|lock\\\\s+ho\\\\s*jao)\\\\b.*")
                || cmd.contains("फोन लॉक") || cmd.contains("फोन को लॉक") || cmd.contains("स्क्रीन लॉक") || cmd.contains("लॉक कर दो") || cmd.contains("लॉक हो जाओ"));
        if (isLockPhoneCmd) {
            bgCommandWindowUntil = 0L;
            String lockRes = JarvisCommandHelper.lockPhoneScreen(this);
            if ("needs_accessibility".equals(lockRes)) {
                speakInBackground(
                    isHindi ? "सर, फोन लॉक करने के लिए जार्विस एक्सेसिबिलिटी सर्विस चालू करें।" : "Sir, please enable Jarvis Accessibility Service to lock your phone screen.",
                    1.05f
                );
            } else if ("needs_owner_voice_auth".equals(lockRes)) {
                speakInBackground(isHindi ? "फोन लॉक करने के लिए ओनर की आवाज कन्फर्म करें।" : "Speak clearly to confirm owner voice lock.", 1.08f);
                mainHandler.postDelayed(() -> waitForTtsEndThenVerifyOwner(isHindi, () -> {
                    String lr = JarvisAccessibilityService.lockPhoneScreenNow();
                    if (lr != null) {
                        speakInBackground(isHindi ? "ओनर वेरीफाई हो गया, फोन लॉक कर रहा हूँ।" : "Owner verified. Locking your phone screen.", 1.06f);
                    }
                }, 0), 320L);
            } else {
                speakInBackground(isHindi ? "जी सर, फोन की स्क्रीन लॉक कर रहा हूँ।" : "Yes, Sir. Locking your phone screen now.", 1.06f);
            }
            return;
        }
        boolean isUnlockPhoneCmd = !lower.matches(".*\\\\b(setting|settings|what|why|how\\\\s+to)\\\\b.*")
            && (lower.matches(".*\\\\b(?:unlock(?:\\\\s+(?:the|my|this))?(?:\\\\s+(?:phone|screen|device|mobile))?(?:\\\\s+lock)?|phone\\\\s+unlock(?:\\\\s+karo|\\\\s+kar\\\\s*do)?|open\\\\s+(?:(?:the|my)\\\\s+)?(?:phone\\\\s+)?lock|lock\\\\s+khol(?:o|do|\\\\s+do)?|phone\\\\s+(?:ka\\\\s+lock\\\\s+)?khol(?:o|do|\\\\s+do)?)\\\\b.*")
                || cmd.contains("लॉक खोल") || cmd.contains("फोन खोल") || cmd.contains("अनलॉक"));
        if (isUnlockPhoneCmd) {
            bgCommandWindowUntil = 0L;
            String quickRes = JarvisCommandHelper.unlockPhoneScreen(this);
            if ("no_pin_set".equals(quickRes)) {
                speakInBackground(isHindi ? "सर, कृपया पहले बॉस कंट्रोल में अपना लॉक पिन सेव करें।" : "Sir, please save your lock PIN in Boss Control first.", 1.06f);
            } else if ("needs_accessibility".equals(quickRes)) {
                speakInBackground(isHindi ? "सर, फोन अनलॉक करने के लिए जार्विस एक्सेसिबिलिटी सर्विस चालू करें।" : "Sir, please enable Jarvis Accessibility Service to unlock the screen automatically.", 1.06f);
            } else if ("already_unlocked".equals(quickRes)) {
                speakInBackground(isHindi ? "सर, आपका फोन पहले से ही अनलॉक है।" : "Sir, your phone is already unlocked.", 1.06f);
            } else if ("needs_owner_voice_auth".equals(quickRes)) {
                speakInBackground(isHindi ? "फोन अनलॉक करने के लिए ओनर की आवाज कन्फर्म करें।" : "Speak clearly to verify owner voice.", 1.08f);
                mainHandler.postDelayed(() -> waitForTtsEndThenVerifyOwner(isHindi, () -> {
                    String pin = JarvisCommandHelper.getDeviceLockPin(this);
                    JarvisAccessibilityService.armPhoneUnlockAndRun(pin != null ? pin : "", null);
                    JarvisAccessibilityService.triggerImmediateUnlock();
                    speakInBackground(isHindi ? "ओनर वेरीफाई हो गया, फोन अनलॉक कर रहा हूँ।" : "Owner verified. Unlocking your phone.", 1.06f);
                }, 0), 320L);
            } else {
                speakInBackground(isHindi ? "जी सर, फोन अनलॉक कर रहा हूँ।" : "Yes sir, unlocking your phone.", 1.08f);
            }
            return;
        }

        // 0b. Automated Busy / Taking-a-Bath Call Handler Mode & Incoming Call Control
        boolean disableBusyCue = lower.matches(".*\\\\b(?:disable|off|turn\\\\s+off|stop|band|hata|close|cancel|end|khatam)\\\\s+(?:the\\\\s+|ye\\\\s+|wo\\\\s+)?(?:busy|bath|auto\\\\s*answer|auto\\\\s*call)\\\\s*(?:mode)?\\\\b.*")
            || (lower.matches(".*\\\\b(?:busy|bath|auto\\\\s*answer|auto\\\\s*call)\\\\b.*") && lower.matches(".*\\\\b(?:off|disable|stop|band|hata|hatao|close|cancel|end|khatam)\\\\b.*"))
            || lower.matches(".*\\\\b(?:i\\\\s+am\\\\s+back|main\\\\s+aa\\\\s+gaya|naha\\\\s+liya|ab\\\\s+free)\\\\b.*")
            || cmd.contains("बिजी मोड बंद") || cmd.contains("मैं नहा लिया")
            || ((cmd.contains("बिजी") || cmd.contains("ऑटो कॉल") || cmd.contains("कॉल मोड")) && (cmd.contains("बंद") || cmd.contains("ऑफ") || cmd.contains("हटाओ") || cmd.contains("रोको") || cmd.contains("खत्म")));
        if (disableBusyCue) {
            JarvisCommandHelper.setBusyCallAutoMode(this, false, "");
            reopenFollowUpAfterTts = true;
            speakInBackground(
                isHindi ? "जी सर, बिजी मोड बंद कर दिया गया है।" : "All set, Sir. Busy call mode is now turned off.",
                1.00f
            );
            return;
        }

        boolean enableBusyCue = (lower.matches(".*\\\\b(?:naha|nahane|bath|shower|meeting|driving|busy|bahar|outside|dad|father|friend|dost)\\\\b.*") && lower.matches(".*\\\\b(?:call|aaye|aayega|answer|utha|mode|on|enable|chalu|bol|bata|baat)\\\\b.*"))
            || lower.matches(".*\\\\b(?:enable|turn\\\\s+on|activate|start)\\\\s+(?:the\\\\s+)?(?:busy|bath|auto\\\\s*answer|auto\\\\s*call)\\\\s*(?:mode|start)?\\\\b.*")
            || lower.matches(".*\\\\bauto\\\\s*call\\\\s*start\\\\b.*")
            || cmd.contains("नहा रहा") || cmd.contains("नहाने जा") || cmd.contains("बाहर हूँ") || cmd.contains("बाहर जा") || cmd.contains("ऑटो कॉल स्टार्ट");
        boolean isImmediateCallControl = lower.matches(".*\\\\b(?:pick\\\\s*up|answer|accept|receive|utha(?:o|lo|le)|uthaiye|end|cut|hang\\\\s*up|disconnect|decline|reject|kaat(?:o|\\\\s*do)?)\\\\b.*")
            && (lower.contains("call") || lower.contains("phone") || cmd.contains("कॉल") || cmd.contains("फोन"));

        if (enableBusyCue && !isImmediateCallControl) {
            Matcher customSayMatch = Pattern.compile("(?i)(?:bol\\\\s*(?:dena|do)(?:\\\\s+ki)?|bata\\\\s*(?:dena|do)(?:\\\\s+ki)?|say(?:\\\\s+that)?|tell\\\\s+(?:them|caller)(?:\\\\s+that)?|बोल\\\\s*(?:देना|दो)(?:\\\\s+कि)?|बोलना)\\\\s+(.+)$").matcher(cmd);
            String busyReason = "";
            boolean hasCustomBusyMsg = false;
            if (customSayMatch.find() && customSayMatch.group(1) != null) {
                busyReason = customSayMatch.group(1).trim().replaceAll("^[\\\"']|[\\\"']$", "").trim();
                hasCustomBusyMsg = !busyReason.isEmpty();
            }
            if (busyReason.isEmpty()) {
                if (lower.contains("naha") || lower.contains("bath") || lower.contains("shower") || cmd.contains("नहा")) {
                    busyReason = "Boss abhi naha rahe hain, thodi der mein call karenge.";
                } else if (lower.contains("outside") || lower.contains("bahar") || lower.contains("home") || cmd.contains("बाहर")) {
                    busyReason = "Boss abhi ghar ke bahar busy hain, thodi der mein phone lagao.";
                } else if (lower.contains("meeting")) {
                    busyReason = "Boss abhi meeting mein busy hain, baad mein call karenge.";
                } else if (lower.contains("driv")) {
                    busyReason = "Boss abhi driving kar rahe hain, pahunch kar call karenge.";
                } else {
                    busyReason = "Boss abhi busy hain, thodi der ke baad phone lagao.";
                }
            }
            JarvisCommandHelper.setBusyCallAutoMode(this, true, busyReason);
            JarvisCommandHelper.setAutoWhatsAppAfterBusyCall(this, true);
            if (hasCustomBusyMsg) {
                JarvisCommandHelper.setBusyCallWhatsAppMessage(this, busyReason);
            }
            reopenFollowUpAfterTts = true;
            speakInBackground(
                isHindi
                    ? "ऑटो व्हाट्सएप कॉल मोड चालू है। कॉल कटते ही मैं मैसेज भेजकर फोन वापस लॉक कर दूँगा।"
                    : "Busy call WhatsApp mode armed. Once a call ends, I will send your WhatsApp reply and lock the phone.",
                1.08f
            );
            return;
        }

        if (isImmediateCallControl) {
            bgCommandWindowUntil = 0L;
            boolean wantsEnd = lower.matches(".*\\\\b(?:end|cut|hang\\\\s*up|disconnect|decline|reject|kaat(?:o|\\\\s*do)?)\\\\b.*") || cmd.contains("काटो") || cmd.contains("कट");
            if (wantsEnd) {
                String endRes = JarvisCommandHelper.endActivePhoneCall(this);
                speakInBackground(
                    "needs_answer_permission".equals(endRes)
                        ? "Sir, please grant Phone Call permission to end calls."
                        : (isHindi ? "जी सर, कॉल काट रहा हूँ।" : "Yes sir, ending the call."),
                    1.15f
                );
                return;
            }
            String ansRes = JarvisCommandHelper.answerIncomingCall(this);
            if ("needs_answer_permission".equals(ansRes)) {
                speakInBackground(isHindi ? "सर, कॉल उठाने के लिए फोन कॉल परमिशन चालू करें।" : "Sir, please grant Answer Phone Calls permission first.", 1.10f);
                return;
            }
            Matcher speakToCallerMatch = Pattern.compile("(?i)(?:tell\\\\s+(?:them|him|her)|say(?:\\\\s+that)?|bol\\\\s*(?:do|dena|de)(?:\\\\s+ki)?|bata\\\\s*(?:do|dena)(?:\\\\s+ki)?)\\\\s+(.+)$").matcher(cmd);
            String callerMsg = "";
            if (speakToCallerMatch.find() && speakToCallerMatch.group(1) != null) {
                callerMsg = speakToCallerMatch.group(1).trim();
            } else if (lower.contains("naha") || lower.contains("bath") || cmd.contains("नहा")) {
                callerMsg = "He is taking a bath right now and will call you back soon.";
            } else if (lower.contains("busy") || cmd.contains("व्यस्त")) {
                callerMsg = "He is busy right now and will call you back shortly.";
            }
            final String spokenToCaller = callerMsg;
            if (!spokenToCaller.isEmpty()) {
                mainHandler.postDelayed(() -> {
                    JarvisCommandHelper.enableSpeakerForCall(this, true);
                    speakInBackground(spokenToCaller, 1.02f, false);
                }, 1350L);
            } else {
                speakInBackground(isHindi ? "जी सर, कॉल उठा रहा हूँ।" : "Yes sir, answering the call.", 1.15f);
            }
            return;
        }

        // 0c. Smart Notification Reader & Proactive Morning/Status Briefing
        boolean wantsNotifRead = lower.matches(".*\\\\b(?:read|check|show|any|new|unread)\\\\s+(?:my\\\\s+|the\\\\s+)?(?:notifications?|messages?|alerts?)\\\\b.*")
            || lower.matches(".*\\\\b(?:koi|naye|naya)\\\\s+(?:message|notification)\\\\b.*")
            || cmd.contains("नोटिफिकेशन पढ़") || cmd.contains("मैसेज आया") || cmd.contains("मैसेज पढ़");
        if (wantsNotifRead) {
            reopenFollowUpAfterTts = true;
            String summary = JarvisNotificationListenerService.getUnreadSummary(this, isHindi);
            speakInBackground(summary, 1.18f);
            return;
        }
        // 0c-2. Iron Man 2 Instant Stealth / Quiet Hush ("चुप रहो", "quiet mode", "stealth")
        boolean wantsStealthSilence = lower.matches("^(?:chup|chup\\\\s+raho|shant|quiet|hush|be\\\\s+quiet|stealth(?:\\\\s+mode)?|shut\\\\s+up)$")
            || lower.matches(".*\\\\b(?:chup\\\\s+raho|stealth\\\\s+mode|quiet\\\\s+mode|shant\\\\s+ho\\\\s+jao)\\\\b.*")
            || cmd.contains("चुप रहो") || cmd.contains("चुप हो जाओ") || cmd.contains("शांत हो जाओ");
        if (wantsStealthSilence) {
            stopAllSpeechAndActions(true, true);
            hideOrbIfShown();
            return;
        }
        // 0c-3. Iron Man 2 Workshop Activation & Live Full-Phone Core Diagnostics
        boolean wantsWorkBriefing = lower.matches(".*\\\\b(?:chalo\\\\s+jarvis|kaam\\\\s+shuru|start\\\\s+work|work\\\\s+mode|brief\\\\s+me|morning\\\\s+brief(?:ing)?|daily\\\\s+brief(?:ing)?|status\\\\s+report|system\\\\s+status)\\\\b.*")
            || cmd.contains("काम शुरू") || cmd.contains("चलो जार्विस") || cmd.contains("ब्रीफिंग") || cmd.contains("मेरा अपडेट") || cmd.contains("दिन का अपडेट") || cmd.contains("वर्क मोड");
        if (wantsWorkBriefing) {
            reopenFollowUpAfterTts = true;
            String briefMsg = JarvisCommandHelper.getPhoneDiagnosticsSummary(this, isHindi, true);
            speakInBackground(briefMsg, 1.18f);
            return;
        }
        boolean wantsPhoneDiagnostics = lower.matches(".*\\\\b(?:phone\\\\s+scan|system\\\\s+scan|health\\\\s+check|diagnostics?|check\\\\s+(?:storage|ram|memory|temp(?:erature)?|phone\\\\s+health)|storage\\\\s+check|ram\\\\s+check|heating|overheat)\\\\b.*")
            || cmd.contains("फोन स्कैन") || cmd.contains("सिस्टम स्कैन") || cmd.contains("स्टोरेज") || cmd.contains("रैम") || cmd.contains("तापमान") || cmd.contains("गर्म") || cmd.contains("हेल्थ चेक");
        if (wantsPhoneDiagnostics) {
            reopenFollowUpAfterTts = true;
            JarvisCommandHelper.recordBehaviorEvent(this, "diagnostics", "Phone Scan");
            String diagMsg = JarvisCommandHelper.getPhoneDiagnosticsSummary(this, isHindi, false);
            speakInBackground(diagMsg, 1.18f);
            return;
        }
        boolean wantsBehaviorReport = lower.matches(".*\\\\b(?:analyze\\\\s+(?:my\\\\s+)?habits?|behaviou?r\\\\s+report|my\\\\s+patterns?|what\\\\s+do\\\\s+i\\\\s+usually\\\\s+do|meri\\\\s+aadat|mujh?e\\\\s+analyze\\\\s+karo|pattern\\\\s+batao|mera\\\\s+data)\\\\b.*")
            || cmd.contains("मेरी आदतें") || cmd.contains("मुझे एनालाइज करो") || cmd.contains("पैटर्न बताओ") || cmd.contains("मेरा डेटा");
        if (wantsBehaviorReport) {
            reopenFollowUpAfterTts = true;
            String reportMsg = JarvisCommandHelper.getBehaviorReport(this, isHindi);
            speakInBackground(reportMsg, 1.18f);
            return;
        }
        boolean wantsNightFocusMode = lower.matches(".*\\\\b(?:night\\\\s+mode|sleep\\\\s+mode|study\\\\s+mode|focus\\\\s+mode)\\\\b.*")
            || cmd.contains("नाइट मोड") || cmd.contains("स्लीप मोड") || cmd.contains("स्टडी मोड") || cmd.contains("फोकस मोड");
        if (wantsNightFocusMode) {
            JarvisCommandHelper.recordBehaviorEvent(this, "device", "Focus Mode");
            JarvisCommandHelper.setRingerMode(this, "vibrate");
            JarvisCommandHelper.controlDeviceSetting(this, "dnd", "on");
            speakInBackground(
                isHindi ? "जी सर, फोकस मोड चालू कर दिया है—फोन वाइब्रेट पर सेट है और ज़रूरी अलर्ट ही आएँगे।" : "Focus mode active, Sir. Ringer is on vibrate with distractions minimized.",
                1.18f
            );
            return;
        }

        // 1. User explicitly asked for standby / background mode OR to open JARVIS UI
        boolean hasOtherAction = lower.matches(".*\\\\b(open|launch|kholo|start|chalu|search|find|play|call|dial|send|message|msg|whatsapp|youtube|instagram|spotify)\\\\b.*")
            || cmd.matches(".*(खोलो|चलाओ|सर्च|कॉल|मैसेज|भेजो).*");
        if (!hasOtherAction && (lower.contains("standby") || lower.contains("stand by") || lower.contains("background mein") || lower.contains("go to background") || cmd.contains("स्टैंडबाय"))) {
            speakInBackground(isHindi ? "जी सर, मैं कूल स्टैंडबाय मोड में बैकग्राउंड में तैयार हूँ।" : "Yes sir, staying on cool standby in the background.", 1.18f);
            return;
        }
        if (lower.matches("^(?:open|launch|show|start)\\\\s+(?:the\\\\s+)?jarvis(?:\\\\s+app)?$")
            || cmd.contains("जार्विस खोलो")) {
            bgCommandWindowUntil = 0L;
            speakInBackground(isHindi ? "जी सर, जार्विस खोल रहा हूँ।" : "Yes sir, opening Jarvis.", 1.18f);
            wakeMainActivityFromBackground("");
            return;
        }

        // 2. Real-time Clock, Date & Day directly in background
        if (lower.matches(".*\\\\b(time|clock|date|day|today)\\\\b.*")
            || lower.contains("samay") || lower.matches(".*\\\\bbaj(?:e|\\\\s*rahe|\\\\s*gaye)\\\\b.*") || lower.contains("tarikh") || lower.contains("din")
            || cmd.contains("समय") || cmd.contains("बजे") || cmd.contains("बज") || cmd.contains("टाइम") || cmd.contains("तारीख") || cmd.contains("दिन")) {
            if (!lower.matches(".*\\\\b(who|pm|prime minister|president|capital|movie|anime|date\\\\s*(?:&|and)?\\\\s*time\\\\s*setting)\\\\b.*")) {
                Date now = new Date();
                String timeStr = new SimpleDateFormat("hh:mm a", Locale.US).format(now);
                String dateStr = new SimpleDateFormat("EEEE, MMMM d, yyyy", Locale.US).format(now);
                boolean asksTime = lower.contains("time") || lower.contains("clock") || lower.contains("samay") || lower.matches(".*\\\\bbaj(?:e|\\\\s*rahe|\\\\s*gaye)\\\\b.*") || cmd.contains("समय") || cmd.contains("बजे") || cmd.contains("बज") || cmd.contains("टाइम");
                boolean asksDate = lower.contains("date") || lower.contains("day") || lower.contains("today") || lower.contains("tarikh") || lower.contains("din") || cmd.contains("तारीख") || cmd.contains("दिन");
                String reply;
                if (asksTime && asksDate) {
                    reply = isHindi ? "जी सर, आज " + dateStr + " है और अभी समय " + timeStr + " हुआ है।" : "Yes sir, today is " + dateStr + ", and the current time is " + timeStr + ".";
                } else if (asksTime) {
                    reply = isHindi ? "जी सर, अभी समय " + timeStr + " हुआ है।" : "Yes sir, the current time is " + timeStr + ".";
                } else {
                    reply = isHindi ? "जी सर, आज " + dateStr + " है।" : "Yes sir, today is " + dateStr + ".";
                }
                reopenFollowUpAfterTts = true;
                speakInBackground(reply, 1.18f);
                return;
            }
        }

        // 3. Battery Status or Battery Saver Setting directly in background
        if ((lower.contains("battery") || lower.contains("charging") || cmd.contains("बैटरी"))
            && !lower.contains("saver") && !lower.contains("power saving") && !lower.contains("setting")) {
            int pct = JarvisCommandHelper.getBatteryPercent(this);
            double tempC = JarvisCommandHelper.getBatteryTempCelsius(this);
            String reply = pct >= 0
                ? (isHindi
                    ? ("जी सर, बैटरी " + pct + "% है" + (tempC > 0 ? " और तापमान " + tempC + " डिग्री है।" : "।"))
                    : ("Yes sir, battery is at " + pct + "%" + (tempC > 0 ? ", temperature " + tempC + " degrees Celsius." : ".")))
                : "Yes sir, battery systems are nominal.";
            reopenFollowUpAfterTts = true;
            speakInBackground(reply, 1.18f);
            return;
        }

        // 4. Ringer & All Android Device Settings
        if (lower.contains("vibrat") || cmd.contains("वाइब्रेशन") || cmd.contains("वाइब्रेट")) {
            String res = JarvisCommandHelper.setRingerMode(this, "vibrate");
            reopenFollowUpAfterTts = !"needs_dnd_permission".equals(res);
            speakInBackground("needs_dnd_permission".equals(res) ? "Sir, please grant Do Not Disturb permission for Jarvis." : "Yes sir, phone switched to Vibration mode.", 1.18f);
            return;
        }
        if (lower.contains("silent mode") || lower.equals("silent") || lower.contains("mute mode") || cmd.contains("साइलेंट")) {
            String res = JarvisCommandHelper.setRingerMode(this, "silent");
            reopenFollowUpAfterTts = !"needs_dnd_permission".equals(res);
            speakInBackground("needs_dnd_permission".equals(res) ? "Sir, please grant Do Not Disturb permission for Jarvis." : "Yes sir, phone switched to Silent mode.", 1.18f);
            return;
        }
        if (lower.contains("normal mode") || lower.contains("ring mode") || cmd.contains("नॉर्मल मोड")) {
            JarvisCommandHelper.setRingerMode(this, "normal");
            reopenFollowUpAfterTts = true;
            speakInBackground("Yes sir, phone switched to Normal mode.", 1.18f);
            return;
        }
        if (lower.contains("wifi") || lower.contains("wi-fi") || cmd.contains("वाईफाई") || cmd.contains("वाई-फाई")) {
            String act = (lower.contains("off") || lower.contains("band") || cmd.contains("बंद")) ? "off" : "on";
            String res = JarvisCommandHelper.controlDeviceSetting(this, "wifi", act);
            reopenFollowUpAfterTts = res.startsWith("ok:");
            speakInBackground(res.startsWith("ok:") ? "Yes sir, Wi-Fi turned " + act + "." : "Yes sir, opened Wi-Fi controls.", 1.18f);
            return;
        }
        if (lower.contains("flashlight") || lower.contains("torch") || cmd.contains("टॉर्च")) {
            String act = (lower.contains("off") || lower.contains("band") || cmd.contains("बंद")) ? "off" : "on";
            JarvisCommandHelper.controlDeviceSetting(this, "flashlight", act);
            reopenFollowUpAfterTts = true;
            speakInBackground("Yes sir, flashlight turned " + act + ".", 1.18f);
            return;
        }
        if (lower.contains("auto rotate") || lower.contains("auto-rotate") || lower.contains("rotation") || cmd.contains("रोटेशन")) {
            String act = (lower.contains("off") || lower.contains("band") || cmd.contains("बंद")) ? "off" : (lower.contains("on") || lower.contains("chalu")) ? "on" : "toggle";
            String res = JarvisCommandHelper.controlDeviceSetting(this, "auto_rotate", act);
            reopenFollowUpAfterTts = res.startsWith("ok:");
            speakInBackground(res.startsWith("ok:") ? "Yes sir, auto rotate updated." : "Yes sir, opened display rotation settings.", 1.05f);
            return;
        }
        if (lower.contains("bluetooth") || cmd.contains("ब्लूटूथ")) {
            JarvisCommandHelper.controlDeviceSetting(this, "bluetooth", "open");
            speakInBackground("Yes sir, opened Bluetooth settings.", 1.05f);
            return;
        }
        if (lower.contains("mobile data") || lower.contains("network") || lower.contains("internet setting") || lower.contains("data off") || lower.contains("data on") || cmd.contains("नेटवर्क") || cmd.contains("मोबाइल डेटा")) {
            JarvisCommandHelper.controlDeviceSetting(this, "network", "open");
            speakInBackground("Yes sir, opened network and mobile data controls.", 1.05f);
            return;
        }
        if (lower.contains("hotspot") || cmd.contains("हॉटस्पॉट")) {
            JarvisCommandHelper.controlDeviceSetting(this, "hotspot", "open");
            speakInBackground("Yes sir, opened hotspot settings.", 1.05f);
            return;
        }
        if (lower.contains("airplane") || lower.contains("flight mode")) {
            JarvisCommandHelper.controlDeviceSetting(this, "airplane", "open");
            speakInBackground("Yes sir, opened airplane mode settings.", 1.05f);
            return;
        }
        if (lower.contains("location") || lower.contains("gps") || cmd.contains("लोकेशन")) {
            JarvisCommandHelper.controlDeviceSetting(this, "location", "open");
            speakInBackground("Yes sir, opened location settings.", 1.05f);
            return;
        }
        if (lower.contains("battery saver") || lower.contains("power saving")) {
            JarvisCommandHelper.controlDeviceSetting(this, "battery_saver", "open");
            speakInBackground("Yes sir, opened battery saver settings.", 1.05f);
            return;
        }
        if (lower.contains("do not disturb") || lower.contains("dnd")) {
            JarvisCommandHelper.controlDeviceSetting(this, "dnd", "open");
            speakInBackground("Yes sir, opened Do Not Disturb settings.", 1.05f);
            return;
        }
        if (lower.contains("display setting") || lower.contains("brightness setting") || lower.contains("screen setting")) {
            JarvisCommandHelper.controlDeviceSetting(this, "display", "open");
            speakInBackground("Yes sir, opened display settings.", 1.05f);
            return;
        }
        if (lower.contains("sound setting") || lower.contains("volume setting")) {
            JarvisCommandHelper.controlDeviceSetting(this, "sound", "open");
            speakInBackground("Yes sir, opened sound settings.", 1.05f);
            return;
        }
        if (lower.contains("storage") || cmd.contains("स्टोरेज")) {
            JarvisCommandHelper.controlDeviceSetting(this, "storage", "open");
            speakInBackground("Yes sir, opened storage settings.", 1.05f);
            return;
        }
        if (lower.contains("apps setting") || lower.contains("app setting")) {
            JarvisCommandHelper.controlDeviceSetting(this, "apps_settings", "open");
            speakInBackground("Yes sir, opened app settings.", 1.05f);
            return;
        }
        if (lower.contains("security setting") || lower.contains("privacy setting")) {
            JarvisCommandHelper.controlDeviceSetting(this, "security", "open");
            speakInBackground("Yes sir, opened security settings.", 1.05f);
            return;
        }
        if (lower.contains("date and time") || lower.contains("date time setting")) {
            JarvisCommandHelper.controlDeviceSetting(this, "date_time", "open");
            speakInBackground("Yes sir, opened date and time settings.", 1.05f);
            return;
        }
        if (lower.contains("accessibility")) {
            JarvisCommandHelper.controlDeviceSetting(this, "accessibility", "open");
            speakInBackground("Yes sir, opened accessibility settings.", 1.05f);
            return;
        }
        if (lower.contains("vpn setting") || lower.equals("vpn")) {
            JarvisCommandHelper.controlDeviceSetting(this, "vpn", "open");
            speakInBackground("Yes sir, opened VPN settings.", 1.05f);
            return;
        }
        if (lower.contains("nfc")) {
            JarvisCommandHelper.controlDeviceSetting(this, "nfc", "open");
            speakInBackground("Yes sir, opened NFC settings.", 1.05f);
            return;
        }
        if (lower.matches(".*\\\\b(?:open|show)\\\\s+(?:phone\\\\s+)?settings\\\\b.*") || cmd.contains("सेटिंग्स खोलो") || cmd.contains("सेटिंग खोलो")) {
            bgCommandWindowUntil = 0L;
            JarvisCommandHelper.controlDeviceSetting(this, "settings", "open");
            speakInBackground("Yes sir, opened phone settings.", 1.05f);
            return;
        }

        // 5. Instagram Search OR Instagram Direct Message
        boolean hasInsta = lower.contains("instagram") || lower.contains("insta") || cmd.contains("इंस्टाग्राम") || cmd.contains("इंस्टा");
        boolean hasMsgVerb = lower.contains("message") || lower.contains("send") || lower.contains("dm") || lower.contains("reply") || lower.contains("bhej") || cmd.contains("मैसेज") || cmd.contains("भेजो");
        boolean hasSearchVerb = lower.matches(".*\\\\b(search|find|look\\\\s*up|watch|sarch)\\\\b.*") || cmd.contains("सर्च") || cmd.contains("खोजो") || cmd.contains("ढूंढो");
        if (hasInsta && hasSearchVerb && !hasMsgVerb) {
            String igSearchQuery = JarvisCommandHelper.extractSearchQuery(cmd);
            if (!igSearchQuery.isEmpty()) {
                bgCommandWindowUntil = 0L;
                speakInBackground(isHindi ? "जी सर, इंस्टाग्राम पर " + igSearchQuery + " सर्च कर रहा हूँ।" : "Yes sir, searching " + igSearchQuery + " on Instagram.", 1.15f);
                JarvisCommandHelper.searchInApp(this, "instagram", igSearchQuery, "https://www.instagram.com/");
                return;
            }
        }
        if (hasInsta && hasMsgVerb) {
            bgCommandWindowUntil = 0L;
            String[] parsedIg = JarvisCommandHelper.parseInstagramDmCommand(cmd);
            String igTarget = parsedIg[0].isEmpty() ? "Instagram" : parsedIg[0];
            speakInBackground("Yes sir, opening Instagram and messaging " + igTarget + ".", 1.08f);
            JarvisCommandHelper.sendInstagramDirect(this, parsedIg[0], parsedIg[1]);
            return;
        }

        // 6. Play Song / Spotify / Video Direct Auto-Play / Music Control (works over lock screen & during playback)
        boolean explicitVideoPlayCmd = lower.matches(".*\\\\b(?:play|start|resume|chalao|chala\\\\s*do)\\\\s+(?:a\\\\s+|the\\\\s+|my\\\\s+|this\\\\s+)?(?:video|youtube)\\\\b.*")
            || cmd.matches(".*(?:वीडियो\\\\s*(?:चलाओ|प्ले|चालू)).*");
        if (explicitVideoPlayCmd && !hasSearchVerb) {
            runLockedActionWithVoiceCheck(isHindi, () -> {
                bgCommandWindowUntil = 0L;
                activeSpeechWindowUntilMs = 0L;
                manualWindowUntilMs = 0L;
                isFollowUpWindow = false;
                reopenFollowUpAfterTts = false;
                shouldResumeExternalMediaAfterReply = false;
                pausedExternalMediaForCommand = false;
                suppressBargeInForMediaLaunch = true;
                postFalseMediaCooldownUntilMs = System.currentTimeMillis() + 5000L;
                JarvisAccessibilityService.armYouTubeAutoPlay("");
                AudioManager amVid = (AudioManager) getSystemService(AUDIO_SERVICE);
                boolean openedYt = JarvisCommandHelper.openAppByName(this, "youtube", "", "");
                if (amVid != null) {
                    mainHandler.postDelayed(() -> {
                        if (!amVid.isMusicActive()) {
                            try {
                                amVid.dispatchMediaKeyEvent(new android.view.KeyEvent(android.view.KeyEvent.ACTION_DOWN, android.view.KeyEvent.KEYCODE_MEDIA_PLAY));
                                amVid.dispatchMediaKeyEvent(new android.view.KeyEvent(android.view.KeyEvent.ACTION_UP, android.view.KeyEvent.KEYCODE_MEDIA_PLAY));
                            } catch (Throwable ignored) {
                            }
                        }
                    }, 950L);
                }
                speakInBackground(openedYt ? (isHindi ? "जी सर, यूट्यूब वीडियो चला रहा हूँ।" : "Yes sir, playing a video on YouTube.") : (isHindi ? "जी सर, वीडियो चला रहा हूँ।" : "Yes sir, playing video."), 1.15f);
            });
            return;
        }
        boolean explicitSpotifyPlay = (lower.contains("spotify") || cmd.contains("स्पॉटिफाई"))
            && (lower.contains("play") || lower.contains("connect") || lower.contains("song") || lower.contains("music") || lower.contains("gaana") || lower.contains("chalao") || lower.contains("bajao"))
            && !lower.contains("search") && !lower.contains("find");
        boolean isNonMusicPlay = lower.matches(".*\\\\b(play\\\\s*store|playstore|game|games|video|youtube|yt|instagram|whatsapp|pubg|bgmi|free\\\\s*fire)\\\\b.*");
        boolean isBareMediaControl = lower.matches("^(?:stop|pause|resume|next|skip|previous|prev|ruko|band\\\\s*karo|chup|silence|stop\\\\s+(?:song|music|video|it|playing|playback)|pause\\\\s+(?:song|music|video|it))$")
            || cmd.matches("^(?:रुको|स्टॉप|पॉज़|गाना\\\\s*रोको|गाना\\\\s*बंद\\\\s*करो|बंद\\\\s*करो)$");
        if (explicitSpotifyPlay
            || isBareMediaControl
            || (!isNonMusicPlay && lower.matches(".*\\\\b(?:play|resume|pause|stop|next|skip|previous|bajao|chalao)(?:\\\\s+.*|$)"))
            || lower.matches(".*\\\\b(?:song|music|gaana)\\\\s+(?:play|chalao|bajao)\\\\b.*")
            || cmd.matches(".*(?:प्ले\\\\s*सॉन्ग|गाना\\\\s*चलाओ|गाना\\\\s*बजाओ|बजाओ|रोको).*")) {
            final String action = (lower.contains("stop") || lower.contains("band") || cmd.contains("बंद") || cmd.contains("स्टॉप") || cmd.contains("रोको") || cmd.contains("रुको")) ? "stop"
                : (lower.contains("pause") || cmd.contains("पॉज़")) ? "pause"
                : (lower.contains("next") || lower.contains("skip")) ? "next"
                : (lower.contains("previous") || lower.contains("prev")) ? "previous" : "play";
            final String rawSongQuery = ("stop".equals(action) || "pause".equals(action) || "next".equals(action) || "previous".equals(action))
                ? ""
                : JarvisCommandHelper.extractSongQuery(cmd);
            // Smart mood / folk / suggestion mapping so Sir never gets stuck picking a track
            String mappedSongQuery = rawSongQuery;
            if ("play".equals(action)) {
                String qLow = rawSongQuery.toLowerCase(Locale.ROOT);
                String cLow = cmd.toLowerCase(Locale.ROOT);
                boolean wantsSuggestionOrMood = qLow.matches("^(?:good|nice|best|achha|accha|mood|random|suggest|something)$")
                    || cLow.contains("mood wala")
                    || cLow.contains("koi achha")
                    || cLow.contains("koi accha")
                    || cLow.contains("suggest")
                    || cLow.contains("sad")
                    || cLow.contains("udaas")
                    || cLow.contains("party")
                    || cLow.contains("dance")
                    || cLow.contains("chill")
                    || cLow.contains("relax")
                    || cLow.contains("lofi")
                    || cLow.contains("gym")
                    || cLow.contains("workout");
                if (qLow.contains("folk") || cLow.contains("folk") || cmd.contains("लोकगीत") || cmd.contains("फोक")) {
                    mappedSongQuery = "best Indian folk songs";
                } else if (wantsSuggestionOrMood) {
                    if (cLow.contains("sad") || cLow.contains("udaas")) mappedSongQuery = "best Hindi sad songs";
                    else if (cLow.contains("party") || cLow.contains("dance")) mappedSongQuery = "trending Hindi party songs";
                    else if (cLow.contains("chill") || cLow.contains("relax") || cLow.contains("lofi")) mappedSongQuery = "Hindi lofi chill songs";
                    else if (cLow.contains("gym") || cLow.contains("workout")) mappedSongQuery = "high energy workout songs";
                    else mappedSongQuery = "trending feel good Hindi songs";
                }
            }
            final String songQuery = mappedSongQuery;
            runLockedActionWithVoiceCheck(isHindi, () -> {
                bgCommandWindowUntil = 0L;
                activeSpeechWindowUntilMs = 0L;
                manualWindowUntilMs = 0L;
                isFollowUpWindow = false;
                reopenFollowUpAfterTts = false;
                shouldResumeExternalMediaAfterReply = false;
                pausedExternalMediaForCommand = false;
                suppressBargeInForMediaLaunch = true;
                if (!"pause".equals(action) && !"stop".equals(action)) {
                    postFalseMediaCooldownUntilMs = System.currentTimeMillis() + 5000L;
                } else {
                    JarvisCommandHelper.pauseActiveMediaSessions(this);
                }
                android.app.KeyguardManager kmPlay = (android.app.KeyguardManager) getSystemService(KEYGUARD_SERVICE);
                boolean lockedForPlay = (kmPlay != null && kmPlay.isKeyguardLocked());
                String songReply;
                if ("play".equals(action)) {
                    if (songQuery.isEmpty()) {
                        songReply = isHindi ? "जी सर, म्यूजिक चला रहा हूँ।" : "Right away, Sir. Playing music now.";
                    } else if (lockedForPlay) {
                        songReply = isHindi ? ("जी सर, " + songQuery + " चलाने की कोशिश कर रहा हूँ।") : ("Trying " + songQuery + ", Sir.");
                    } else {
                        songReply = isHindi ? ("जी सर, " + songQuery + " चला रहा हूँ।") : ("Right away, Sir. Playing " + songQuery + ".");
                    }
                } else if ("next".equals(action) || "previous".equals(action)) {
                    songReply = isHindi ? "हो गया सर।" : "Done, Sir.";
                } else {
                    songReply = isHindi ? "जी सर, रोक दिया।" : "Stopped, Sir.";
                }
                speakInBackground(songReply, 1.20f);
                JarvisCommandHelper.recordBehaviorEvent(this, "music", songQuery);
                JarvisCommandHelper.playMusicOrMedia(this, action, songQuery);
            });
            return;
        }

        // 6b. Comment / Status Reply Automation (YouTube, Instagram, or WhatsApp Status)
        boolean wantsStatusReply = (lower.contains("status") || cmd.contains("स्टेटस"))
            && (lower.matches(".*\\\\b(comment|reply|msg|message|bhej)\\\\b.*") || cmd.contains("कमेंट") || cmd.contains("रिप्लाई") || cmd.contains("मैसेज") || cmd.contains("भेजो"));
        if (lower.matches(".*\\\\bcomment\\\\b.*") || cmd.contains("कमेंट") || wantsStatusReply) {
            String commentTargetApp = "";
            if (lower.contains("whatsapp") || cmd.contains("व्हाट्सएप")) commentTargetApp = "whatsapp";
            else if (lower.contains("instagram") || lower.contains("insta") || cmd.contains("इंस्टाग्राम") || cmd.contains("इंस्टा")) commentTargetApp = "instagram";
            else if (lower.contains("youtube") || lower.contains("yt") || cmd.contains("यूट्यूब")) commentTargetApp = "youtube";

            String commentBody = cmd
                .replaceAll("(?i)^.*?\\\\b(?:whatsapp|instagram|insta|youtube|yt)?\\\\s*(?:status|story|reel|video)?\\\\s*(?:par|pe|per|mein|me|on)?\\\\s*(?:comment|reply)\\\\s*(?:karo|kar\\\\s*do|on\\\\s+(?:this|the)\\\\s+(?:video|status|reel|post)|likho|bhej(?:o)?|send)?\\\\s*[:,-]?\\\\s*", "")
                .replaceAll("^.*?(?:व्हाट्सएप|इंस्टाग्राम|इंस्टा|यूट्यूब)?\\\\s*(?:स्टेटस|स्टोरी|रील|वीडियो)?\\\\s*(?:पर|में)?\\\\s*(?:कमेंट|रिप्लाई)\\\\s*(?:करो|कर\\\\s*दो|लिखो|भेजो)?\\\\s*[:,-]?\\\\s*", "")
                .replaceAll("(?i)\\\\b(?:karo|kar\\\\s*do|bhejo|likho)\\\\s*$", "")
                .trim();
            if (!commentBody.isEmpty()) {
                final String finalComment = commentBody;
                final String finalTargetApp = commentTargetApp;
                JarvisAccessibilityService.armCommentForApp(finalComment, finalTargetApp);
                String appLabelHi = "whatsapp".equals(finalTargetApp) ? "व्हाट्सएप स्टेटस पर" : ("instagram".equals(finalTargetApp) ? "इंस्टाग्राम पर" : "स्क्रीन पर");
                String appLabelEn = "whatsapp".equals(finalTargetApp) ? "on WhatsApp status" : ("instagram".equals(finalTargetApp) ? "on Instagram" : "on the open post");
                speakInBackground(
                    isHindi ? ("जी सर, " + appLabelHi + " कमेंट कर रहा हूँ: " + finalComment) : ("Right away, Sir. Posting " + appLabelEn + ": " + finalComment),
                    1.15f
                );
                return;
            } else {
                reopenFollowUpAfterTts = true;
                speakInBackground(
                    isHindi ? "जी सर, क्या कमेंट या रिप्लाई भेजना है? कृपया बोलिए।" : "Yes sir, what comment or reply would you like me to post?",
                    1.12f
                );
                return;
            }
        }

        // 7. Direct Phone Call
        if ((lower.matches(".*\\\\b(call|dial|ring)\\\\b.*") || cmd.matches(".*(कॉल|फोन\\\\s*करो|फोन\\\\s*लगा).*"))
            && !lower.contains("whatsapp") && !lower.contains("message") && !lower.contains("app")) {
            final String person = JarvisCommandHelper.extractPersonName(cmd);
            if (!person.isEmpty()) {
                runLockedActionWithVoiceCheck(isHindi, () -> {
                    bgCommandWindowUntil = 0L;
                    activeSpeechWindowUntilMs = 0L;
                    manualWindowUntilMs = 0L;
                    isFollowUpWindow = false;
                    reopenFollowUpAfterTts = false;
                    shouldResumeExternalMediaAfterReply = false;
                    pausedExternalMediaForCommand = false;
                    suppressBargeInForMediaLaunch = true;
                    speakInBackground("Yes sir, calling " + person + " directly.", 1.08f);
                    JarvisCommandHelper.recordBehaviorEvent(this, "call", person);
                    String callRes = JarvisCommandHelper.makeDirectCall(this, "", person);
                    if ("no_number".equals(callRes)) {
                        speakInBackground("Sir, I could not find " + person + " in your contacts.", 1.05f);
                    }
                });
                return;
            }
        }

        // 8. Direct WhatsApp Message (closes command window immediately so it only fires ONCE)
        if (lower.contains("whatsapp") || lower.contains("message") || lower.matches(".*\\\\bmsg\\\\b.*") || lower.contains("bhej") || cmd.contains("व्हाट्सएप") || cmd.contains("मैसेज") || cmd.contains("भेजो") || cmd.contains("लिखो")) {
            final String person = JarvisCommandHelper.extractPersonName(cmd);
            final String body = JarvisCommandHelper.extractMessageBody(cmd, person);
            runLockedActionWithVoiceCheck(isHindi, () -> {
                bgCommandWindowUntil = 0L;
                activeSpeechWindowUntilMs = 0L;
                manualWindowUntilMs = 0L;
                isFollowUpWindow = false;
                reopenFollowUpAfterTts = false;
                shouldResumeExternalMediaAfterReply = false;
                pausedExternalMediaForCommand = false;
                suppressBargeInForMediaLaunch = true;
                String res = JarvisCommandHelper.sendWhatsAppDirect(this, "", body, person);
                if (!"deduped".equals(res)) {
                    JarvisCommandHelper.recordBehaviorEvent(this, "whatsapp", person);
                    speakInBackground("Yes sir, sending WhatsApp message to " + (person.isEmpty() ? "contact" : person) + ".", 1.12f);
                }
            });
            return;
        }

        // 9. Search YouTube / Spotify / Instagram / Google / Maps (route complex how-to/problem queries to Gemini for real answers + clean queries)
        boolean isSpokenQuestionForm = lower.matches(".*\\\\b(what\\\\s+is|what\\\\s+are|what\\\\s+was|who\\\\s+is|who\\\\s+was|why\\\\s+is|how\\\\s+does|how\\\\s+to|kaise|kaisa|kaisi|kaun|kahan|editing|batao|samjhao|define|explain|meaning\\\\s+of)\\\\b.*")
            || cmd.contains("क्या है") || cmd.contains("कौन है") || cmd.contains("कैसे") || cmd.contains("कैसा") || cmd.contains("कहाँ") || cmd.contains("एडिटिंग") || cmd.contains("?");
        String[] cmdWords = lower.split("\\\\s+");
        boolean isSimpleDirectSearch = cmdWords.length <= 7 && !isSpokenQuestionForm;
        final boolean wantsYouTubeAutoPlay = lower.matches(".*\\\\b(play|lagao|laga\\\\s*do|chalao|chala\\\\s*do)\\\\b.*")
            || cmd.contains("प्ले") || cmd.contains("लगाओ") || cmd.contains("लगा दो") || cmd.contains("चलाओ") || cmd.contains("चला दो");
        if (hasSearchVerb && isSimpleDirectSearch && !lower.contains("whatsapp")) {
            final String appTarget = (lower.contains("youtube") || cmd.contains("यूट्यूब") || lower.contains("video") || cmd.contains("वीडियो"))
                ? "youtube"
                : lower.contains("spotify") || cmd.contains("स्पॉटिफाई")
                ? "spotify"
                : (hasInsta)
                ? "instagram"
                : (lower.contains("maps") || cmd.contains("मैप्स"))
                ? "maps"
                : (lower.contains("play store") || cmd.contains("प्ले स्टोर"))
                ? "playstore"
                : "google";
            final String query = JarvisCommandHelper.extractSearchQuery(cmd);
            if (!query.isEmpty()) {
                runLockedActionWithVoiceCheck(isHindi, () -> {
                    bgCommandWindowUntil = 0L;
                    activeSpeechWindowUntilMs = 0L;
                    manualWindowUntilMs = 0L;
                    isFollowUpWindow = false;
                    reopenFollowUpAfterTts = false;
                    shouldResumeExternalMediaAfterReply = false;
                    pausedExternalMediaForCommand = false;
                    suppressBargeInForMediaLaunch = true;
                    if (("google".equals(appTarget) || "youtube".equals(appTarget)) && !JarvisCommandHelper.isNetworkAvailable(this)) {
                        speakInBackground(
                            isHindi
                                ? "सर, गूगल या यूट्यूब सर्च के लिए इंटरनेट या वाई-फाई चालू करें। ऐप्स, कॉल, अलार्म, रूटीन, व्हाट्सएप और अनलॉक ऑफलाइन काम करते हैं।"
                                : "Sir, please turn on mobile data or Wi-Fi for Google and YouTube search. Apps, calls, alarms, routines, WhatsApp, and unlock work offline.",
                            1.06f
                        );
                        return;
                    }
                    if ("spotify".equals(appTarget) || ("youtube".equals(appTarget) && wantsYouTubeAutoPlay)) {
                        postFalseMediaCooldownUntilMs = System.currentTimeMillis() + 5000L;
                    }
                    String fbUrl = "youtube".equals(appTarget)
                        ? "https://www.youtube.com/results?search_query=" + Uri.encode(query)
                        : "instagram".equals(appTarget)
                        ? "https://www.instagram.com/"
                        : "playstore".equals(appTarget)
                        ? "https://play.google.com/store/search?q=" + Uri.encode(query) + "&c=apps"
                        : "https://www.google.com/search?q=" + Uri.encode(query);
                    speakInBackground("youtube".equals(appTarget) && wantsYouTubeAutoPlay ? (isHindi ? "जी सर, यूट्यूब पर " + query + " चला रहा हूँ।" : "Yes sir, playing " + query + " on YouTube.") : ("Yes sir, searching " + query + " on " + appTarget + "."), 1.15f);
                    JarvisCommandHelper.searchInApp(this, appTarget, query, fbUrl, "youtube".equals(appTarget) && wantsYouTubeAutoPlay);
                });
                return;
            }
        }

        // 10. Open Any Phone App
        if (lower.matches("^(?:open|launch|start|kholo)\\\\b.*") || cmd.contains("खोलो") || lower.endsWith(" kholo")) {
            if (lower.matches("^(?:open|launch|start)\\\\s+(?:the\\\\s+|this\\\\s+)?app(?:\\\\s+in\\\\s+(?:the\\\\s+)?background)?$")) {
                bgCommandWindowUntil = 0L;
                activeSpeechWindowUntilMs = 0L;
                manualWindowUntilMs = 0L;
                shouldResumeExternalMediaAfterReply = false;
                pausedExternalMediaForCommand = false;
                suppressBargeInForMediaLaunch = true;
                speakInBackground(isHindi ? "जी सर, जार्विस खोल रहा हूँ।" : "Yes sir, opening Jarvis.", 1.25f);
                wakeMainActivityFromBackground("");
                return;
            }
            String rawAppQuery = cmd
                .replaceFirst("^(?i)(?:open|launch|start|kholo|खोलो)\\\\s+", "")
                .replaceFirst("(?i)\\\\s+(?:kholo|खोलो|open)$", "")
                .trim();
            final String appQuery = JarvisCommandHelper.cleanAppQueryName(rawAppQuery);
            if (!appQuery.isEmpty() && !"the".equalsIgnoreCase(appQuery)) {
                runLockedActionWithVoiceCheck(isHindi, () -> {
                    bgCommandWindowUntil = 0L;
                    activeSpeechWindowUntilMs = 0L;
                    manualWindowUntilMs = 0L;
                    isFollowUpWindow = false;
                    reopenFollowUpAfterTts = false;
                    shouldResumeExternalMediaAfterReply = false;
                    pausedExternalMediaForCommand = false;
                    suppressBargeInForMediaLaunch = true;
                    boolean opened = JarvisCommandHelper.openAppByName(this, appQuery, "", "");
                    if (opened) {
                        JarvisCommandHelper.recordBehaviorEvent(this, "app", appQuery);
                        speakInBackground(isHindi ? "जी सर, " + appQuery + " खोल रहा हूँ।" : "Yes sir, opening " + appQuery + ".", 1.25f);
                    } else {
                        speakInBackground(isHindi ? "सर, बैकग्राउंड से ऐप खोलने के लिए Display Over Other Apps या Accessibility चालू करें।" : "Sir, please enable Display Over Other Apps or Accessibility Service so I can launch " + appQuery + " from background.", 1.15f);
                    }
                });
                return;
            }
        }

        // 10b. Generic Hands-Free OS / Screen Controls (Tap button, Scroll, Back, Home, Recents, Notifications, Screenshot, Toggle, Type)
        if (lower.matches(".*\\\\b(?:go\\\\s+back|back\\\\s+button|piche\\\\s+jao|peeche\\\\s+jao)\\\\b.*") || cmd.contains("पीछे जाओ")) {
            bgCommandWindowUntil = 0L;
            String res = JarvisCommandHelper.performUiControl(this, "back", "", "");
            speakInBackground("needs_accessibility".equals(res) ? (isHindi ? "सर, स्क्रीन कंट्रोल के लिए जार्विस एक्सेसिबिलिटी सर्विस चालू करें।" : "Sir, please enable Jarvis Accessibility Service for screen control.") : (isHindi ? "जी सर।" : "Going back, sir."), 1.15f);
            return;
        }
        if (lower.matches(".*\\\\b(?:go\\\\s+home|home\\\\s+screen|go\\\\s+to\\\\s+home)\\\\b.*") || cmd.contains("होम स्क्रीन")) {
            bgCommandWindowUntil = 0L;
            shouldResumeExternalMediaAfterReply = false;
            pausedExternalMediaForCommand = false;
            String res = JarvisCommandHelper.performUiControl(this, "home", "", "");
            speakInBackground("needs_accessibility".equals(res) ? (isHindi ? "सर, होम स्क्रीन पर जाने के लिए एक्सेसिबिलिटी चालू करें।" : "Sir, please enable Accessibility Service for home navigation.") : (isHindi ? "जी सर, होम स्क्रीन।" : "Going to home screen, sir."), 1.15f);
            return;
        }
        if (lower.matches(".*\\\\b(?:recent\\\\s+apps|recents|open\\\\s+recents|show\\\\s+recents)\\\\b.*") || cmd.contains("रीसेंट ऐप्स")) {
            bgCommandWindowUntil = 0L;
            String res = JarvisCommandHelper.performUiControl(this, "recents", "", "");
            speakInBackground("needs_accessibility".equals(res) ? "Sir, please enable Accessibility Service." : "Opening recent apps, sir.", 1.15f);
            return;
        }
        if (lower.matches(".*\\\\b(?:open\\\\s+notifications|notification\\\\s+panel|show\\\\s+notifications)\\\\b.*") || cmd.contains("नोटिफिकेशन खोल")) {
            bgCommandWindowUntil = 0L;
            String res = JarvisCommandHelper.performUiControl(this, "notifications", "", "");
            speakInBackground("needs_accessibility".equals(res) ? "Sir, please enable Accessibility Service." : "Opening notifications, sir.", 1.15f);
            return;
        }
        if (lower.matches(".*\\\\b(?:take\\\\s+(?:a\\\\s+)?screenshot|screenshot)\\\\b.*") || cmd.contains("स्क्रीनशॉट")) {
            bgCommandWindowUntil = 0L;
            String res = JarvisCommandHelper.performUiControl(this, "screenshot", "", "");
            speakInBackground("needs_accessibility".equals(res) ? "Sir, please enable Accessibility Service to take a screenshot." : (isHindi ? "स्क्रीनशॉट ले रहा हूँ, सर।" : "Taking screenshot, sir."), 1.15f);
            return;
        }
        if (lower.matches(".*\\\\b(?:scroll\\\\s+down|swipe\\\\s+down|niche\\\\s+scroll|neeche\\\\s+karo)\\\\b.*") || cmd.contains("नीचे स्क्रॉल")) {
            reopenFollowUpAfterTts = true;
            String res = JarvisCommandHelper.performUiControl(this, "scroll_down", "", "");
            speakInBackground("needs_accessibility".equals(res) ? "Sir, please enable Accessibility Service to scroll." : (isHindi ? "जी सर, नीचे स्क्रॉल कर रहा हूँ।" : "Scrolling down, sir."), 1.15f);
            return;
        }
        if (lower.matches(".*\\\\b(?:scroll\\\\s+up|swipe\\\\s+up|upar\\\\s+scroll|oopar\\\\s+karo)\\\\b.*") || cmd.contains("ऊपर स्क्रॉल")) {
            reopenFollowUpAfterTts = true;
            String res = JarvisCommandHelper.performUiControl(this, "scroll_up", "", "");
            speakInBackground("needs_accessibility".equals(res) ? "Sir, please enable Accessibility Service to scroll." : (isHindi ? "जी सर, ऊपर स्क्रॉल कर रहा हूँ।" : "Scrolling up, sir."), 1.15f);
            return;
        }
        Matcher clickUiMatcher = Pattern.compile("(?i)(?:tap|click|press|hit|select|dabao|chuno|दबाओ|क्लिक\\\\s*करो)\\\\s+(?:the\\\\s+|on\\\\s+)?(.+?)(?:\\\\s+(?:button|icon|link|tab|option))?$").matcher(cmd.trim());
        if (clickUiMatcher.find() && clickUiMatcher.group(1) != null) {
            String uiTarget = clickUiMatcher.group(1).trim();
            if (!uiTarget.isEmpty() && !lower.contains("call")) {
                reopenFollowUpAfterTts = true;
                String res = JarvisCommandHelper.performUiControl(this, "click", uiTarget, "");
                speakInBackground(
                    "needs_accessibility".equals(res)
                        ? (isHindi ? "सर, स्क्रीन पर बटन दबाने के लिए एक्सेसिबिलिटी चालू करें।" : "Sir, please enable Jarvis Accessibility Service to tap screen controls.")
                        : ("ok".equals(res)
                            ? (isHindi ? "जी सर, " + uiTarget + " दबा रहा हूँ।" : "Tapping " + uiTarget + ", sir.")
                            : (isHindi ? "सर, स्क्रीन पर " + uiTarget + " नहीं मिला।" : "I could not find " + uiTarget + " on screen, sir.")),
                    1.12f
                );
                return;
            }
        }
        Matcher typeUiMatcher = Pattern.compile("(?i)(?:type|write|likho|टाइप\\\\s*करो)\\\\s+(.+)$").matcher(cmd.trim());
        if (typeUiMatcher.find() && typeUiMatcher.group(1) != null && !lower.contains("whatsapp") && !lower.contains("instagram")) {
            String typeVal = typeUiMatcher.group(1).trim();
            if (!typeVal.isEmpty()) {
                reopenFollowUpAfterTts = true;
                String res = JarvisCommandHelper.performUiControl(this, "type_text", "", typeVal);
                speakInBackground("ok".equals(res) ? (isHindi ? "जी सर, टाइप कर दिया है।" : "Typed that on screen, sir.") : "Could not find an active text box, sir.", 1.12f);
                return;
            }
        }

        // 10b-2. Persistent Time Reminders & Daily Routines ("Shaam ko 6 baje padhai ki yaad dila dena", "15 minute baad paani peene ki yaad dilana")
        boolean hasReminderCue = lower.matches(".*\\\\b(?:remind(?:\\\\s+me)?|reminder|yaad\\\\s*dila(?:na|do|dena)?|yad\\\\s*dila(?:na|do|dena)?|daily\\\\s+routine|routine\\\\s+set)\\\\b.*")
            || cmd.contains("याद दिला") || cmd.contains("रिमाइंडर") || cmd.contains("रूटीन");
        if (hasReminderCue) {
            long nowMs = System.currentTimeMillis();
            long triggerMs = 0L;
            boolean isDaily = lower.matches(".*\\\\b(?:daily|everyday|every\\\\s+day|roz|har\\\\s+roz|rozana)\\\\b.*")
                || cmd.contains("रोज़") || cmd.contains("रोज") || cmd.contains("हर दिन");
            String spokenTime = "";

            // Relative offset: "15 minute baad" / "in 20 minutes" / "1 hour baad"
            Matcher relHm = Pattern.compile("(\\\\d+)\\\\s*(?:hours?|hrs?|hr|ghante|ghanta|घंटे|घंटा)\\\\s*(?:baad|bad|later|after)?").matcher(lower);
            Matcher relMm = Pattern.compile("(\\\\d+)\\\\s*(?:minutes?|mins?|min|minute|मिनट)\\\\s*(?:baad|bad|later|after)?").matcher(lower);
            boolean hasRelPhrase = lower.matches(".*\\\\b(?:baad|bad|later|after|in\\\\s+\\\\d+)\\\\b.*") || cmd.contains("बाद");
            if (hasRelPhrase && (relHm.find() || relMm.find())) {
                long addMs = 0L;
                relHm.reset();
                if (relHm.find()) addMs += Long.parseLong(relHm.group(1)) * 3600000L;
                relMm.reset();
                if (relMm.find()) addMs += Long.parseLong(relMm.group(1)) * 60000L;
                if (addMs > 0L) {
                    triggerMs = nowMs + addMs;
                    spokenTime = new SimpleDateFormat("hh:mm a", Locale.US).format(new Date(triggerMs));
                }
            }

            // Explicit clock time: "6 baje", "7:30 PM", "shaam ko 6 baje"
            if (triggerMs == 0L) {
                Matcher clk = Pattern.compile("\\\\b(\\\\d{1,2})\\\\s*[:.]\\\\s*(\\\\d{2})\\\\s*(am|pm|a\\\\.m\\\\.|p\\\\.m\\\\.)?\\\\b|\\\\b(\\\\d{1,2})\\\\s*(?:o['’]?\\\\s*clock|baje|बजे|am|pm|a\\\\.m\\\\.|p\\\\.m\\\\.)\\\\b|(?:at|ko|par|pe)\\\\s+(\\\\d{1,2})\\\\b", Pattern.CASE_INSENSITIVE).matcher(lower);
                if (clk.find()) {
                    String hStr = clk.group(1) != null ? clk.group(1) : (clk.group(4) != null ? clk.group(4) : clk.group(5));
                    int hr = hStr != null ? Math.max(0, Math.min(23, Integer.parseInt(hStr))) : 9;
                    int mn = clk.group(2) != null ? Math.max(0, Math.min(59, Integer.parseInt(clk.group(2)))) : 0;
                    String mer = clk.group(3) != null ? clk.group(3).toLowerCase(Locale.ROOT) : "";
                    if (mer.isEmpty() && clk.group(0) != null) {
                        String g0 = clk.group(0).toLowerCase(Locale.ROOT);
                        if (g0.contains("pm")) mer = "pm";
                        else if (g0.contains("am")) mer = "am";
                    }
                    if (mer.isEmpty()) {
                        if (lower.matches(".*\\\\b(?:pm|p\\\\.m\\\\.|shaam|sham|evening|night|raat|dopahar|afternoon)\\\\b.*") || cmd.contains("शाम") || cmd.contains("रात") || cmd.contains("दोपहर")) mer = "pm";
                        else if (lower.matches(".*\\\\b(?:am|a\\\\.m\\\\.|subah|morning|savere)\\\\b.*") || cmd.contains("सुबह")) mer = "am";
                    }
                    if (mer.startsWith("p") && hr >= 1 && hr < 12) hr += 12;
                    else if (mer.startsWith("a") && hr == 12) hr = 0;

                    Calendar cal = Calendar.getInstance();
                    cal.set(Calendar.HOUR_OF_DAY, hr);
                    cal.set(Calendar.MINUTE, mn);
                    cal.set(Calendar.SECOND, 0);
                    cal.set(Calendar.MILLISECOND, 0);
                    if (cal.getTimeInMillis() <= nowMs + 5000L) {
                        cal.add(Calendar.DAY_OF_MONTH, 1);
                    }
                    triggerMs = cal.getTimeInMillis();
                    spokenTime = new SimpleDateFormat("hh:mm a", Locale.US).format(cal.getTime());
                }
            }
            if (triggerMs == 0L) {
                triggerMs = nowMs + 30 * 60000L;
                spokenTime = new SimpleDateFormat("hh:mm a", Locale.US).format(new Date(triggerMs));
            }
            String remTopic = cmd
                .replaceAll("(?i)\\\\b(?:hey|ok|okay|jarvis|please|remind\\\\s+me|set\\\\s+(?:a\\\\s+)?reminder|reminder|yaad\\\\s*dila(?:na|do|dena)?|yad\\\\s*dila(?:na|do|dena)?|daily|everyday|roz|har\\\\s+roz|rozana|shaam|sham|subah|raat|dopahar|ko|baje|minute|minutes|min|ghante|hour|hours|baad|bad|at|for|to|ki|ka|karne)\\\\b", " ")
                .replaceAll("(शाम|सुबह|रात|दोपहर|बजे|मिनट|घंटे|बाद|को|की|का|करने|याद\\\\s*दिला(?:ना|ओ|दो|देना)|रिमाइंडर|रोज़|हर\\\\s+दिन)", " ")
                .replaceAll("\\\\b\\\\d{1,2}(?:[:.]\\\\d{2})?\\\\s*(?:am|pm)?\\\\b", " ")
                .replaceAll("\\\\s+", " ")
                .trim();
            if (remTopic.isEmpty()) remTopic = isHindi ? "ज़रूरी काम" : "Your scheduled task";
            JarvisCommandHelper.scheduleReminder(this, remTopic, triggerMs, isDaily);
            bgCommandWindowUntil = 0L;
            speakInBackground(
                isHindi
                    ? "ठीक है बॉस, मैंने " + spokenTime + " के लिए रिमाइंडर सेट कर दिया है: " + remTopic + (isDaily ? " (रोज़ाना)" : "")
                    : "Got it, Boss! I have set a " + (isDaily ? "daily " : "") + "reminder for " + spokenTime + ": " + remTopic,
                1.04f
            );
            return;
        }

        // 10c. Timer & Alarm native execution ("set a timer of 2 minutes", "alarm of 7 o'clock")
        if (lower.contains("timer") || cmd.contains("टाइमर")) {
            int totalSec = 0;
            Matcher hm = Pattern.compile("(\\\\d+(?:\\\\.\\\\d+)?)\\\\s*(?:hours?|hrs?|hr|ghante|ghanta|घंटे|घंटा)\\\\b").matcher(lower);
            Matcher mm = Pattern.compile("(\\\\d+(?:\\\\.\\\\d+)?)\\\\s*(?:minutes?|mins?|min|minute|मिनट)\\\\b").matcher(lower);
            Matcher sm = Pattern.compile("(\\\\d+(?:\\\\.\\\\d+)?)\\\\s*(?:seconds?|secs?|sec|सेकंड)\\\\b").matcher(lower);
            if (hm.find()) totalSec += Math.round(Float.parseFloat(hm.group(1)) * 3600f);
            if (mm.find()) totalSec += Math.round(Float.parseFloat(mm.group(1)) * 60f);
            if (sm.find()) totalSec += Math.round(Float.parseFloat(sm.group(1)));
            if (totalSec <= 0) {
                Matcher bm = Pattern.compile("\\\\b(\\\\d+)\\\\b").matcher(lower);
                if (bm.find()) totalSec = Integer.parseInt(bm.group(1)) * 60;
            }
            if (totalSec <= 0) totalSec = 120;
            bgCommandWindowUntil = 0L;
            JarvisCommandHelper.setTimer(this, totalSec, "Jarvis Timer");
            int mins = totalSec / 60;
            int secs = totalSec % 60;
            String durHi = mins > 0 ? (mins + " मिनट" + (secs > 0 ? " " + secs + " सेकंड" : "")) : (secs + " सेकंड");
            String durEn = mins > 0 ? (mins + " minute" + (mins > 1 ? "s" : "") + (secs > 0 ? " " + secs + " seconds" : "")) : (secs + " seconds");
            speakInBackground(isHindi ? "जी सर, " + durHi + " का टाइमर लगा दिया है।" : "Right away, Sir. Setting a " + durEn + " timer now.", 1.08f);
            return;
        }
        if (lower.contains("alarm") || cmd.contains("अलार्म")) {
            int hour = 7;
            int minute = 0;
            String meridiem = "";
            Matcher tm = Pattern.compile("\\\\b(\\\\d{1,2})\\\\s*[:.]\\\\s*(\\\\d{2})\\\\s*(am|pm|a\\\\.m\\\\.|p\\\\.m\\\\.)?\\\\b|\\\\b(\\\\d{1,2})\\\\s*(?:o['’]?\\\\s*clock|baje|बजे|am|pm|a\\\\.m\\\\.|p\\\\.m\\\\.)\\\\b|(?:for|of|at|ko|par|pe)\\\\s+(\\\\d{1,2})\\\\b", Pattern.CASE_INSENSITIVE).matcher(lower);
            if (tm.find()) {
                String hStr = tm.group(1) != null ? tm.group(1) : (tm.group(4) != null ? tm.group(4) : tm.group(5));
                if (hStr != null) hour = Math.max(0, Math.min(23, Integer.parseInt(hStr)));
                if (tm.group(2) != null) minute = Math.max(0, Math.min(59, Integer.parseInt(tm.group(2))));
                if (tm.group(3) != null) meridiem = tm.group(3).toLowerCase(Locale.ROOT);
                else if (tm.group(0) != null && tm.group(0).toLowerCase(Locale.ROOT).contains("pm")) meridiem = "pm";
                else if (tm.group(0) != null && tm.group(0).toLowerCase(Locale.ROOT).contains("am")) meridiem = "am";
            }
            if (meridiem.isEmpty()) {
                if (lower.matches(".*\\\\b(?:pm|p\\\\.m\\\\.|shaam|sham|evening|night|raat|dopahar|afternoon)\\\\b.*") || cmd.contains("शाम") || cmd.contains("रात")) meridiem = "pm";
                else if (lower.matches(".*\\\\b(?:am|a\\\\.m\\\\.|subah|morning|savere)\\\\b.*") || cmd.contains("सुबह")) meridiem = "am";
            }
            if (meridiem.startsWith("p") && hour >= 1 && hour < 12) hour += 12;
            else if (meridiem.startsWith("a") && hour == 12) hour = 0;
            bgCommandWindowUntil = 0L;
            JarvisCommandHelper.setAlarm(this, hour, minute, "Jarvis Alarm");
            int h12 = (hour % 12) == 0 ? 12 : (hour % 12);
            String ampm = hour >= 12 ? "PM" : "AM";
            String tFmt = h12 + ":" + (minute < 10 ? "0" + minute : String.valueOf(minute)) + " " + ampm;
            speakInBackground(isHindi ? "जी सर, " + tFmt + " का अलार्म सेट कर दिया है।" : "Right away, Sir. Setting your alarm for " + tFmt + ".", 1.08f);
            return;
        }

        // 10d. Real Camera / Selfie Hands-Free Capture
        boolean wantsSelfie = lower.matches(".*\\\\b(?:selfie|front\\\\s*camera|selphi)\\\\b.*") || cmd.contains("सेल्फी");
        boolean wantsPhoto = (lower.matches(".*\\\\b(?:take|click|capture|shoot|snap|khicho|le\\\\s*lo)\\\\b.*") || cmd.contains("खींचो") || cmd.contains("ले लो"))
            && (lower.matches(".*\\\\b(?:photo|picture|pic|camera|snapshot)\\\\b.*") || cmd.contains("फोटो") || cmd.contains("कैमरा"));
        if ((wantsSelfie || wantsPhoto) && !lower.matches(".*\\\\b(?:show|my|owner|saved)\\\\s+(?:photo|photos|images|vault)\\\\b.*")) {
            bgCommandWindowUntil = 0L;
            shouldResumeExternalMediaAfterReply = false;
            pausedExternalMediaForCommand = false;
            JarvisCommandHelper.openCameraAndCapture(this, wantsSelfie);
            boolean a11yReady = JarvisAccessibilityService.isEnabled(this);
            String camReply;
            if (wantsSelfie) {
                camReply = a11yReady
                    ? (isHindi ? "जी सर, फ्रंट कैमरा खोलकर सेल्फी ले रहा हूँ।" : "Right away, Sir. Opening front camera and capturing your selfie.")
                    : (isHindi ? "जी सर, कैमरा खोल दिया है। ऑटो क्लिक के लिए सेटिंग्स में JARVIS Accessibility चालू करें।" : "Camera opened, Sir. Enable JARVIS Accessibility in Settings for automatic shutter capture.");
            } else {
                camReply = isHindi ? "जी सर, कैमरा खोल दिया है।" : "Right away, Sir. Opening your camera now.";
            }
            speakInBackground(camReply, 1.08f);
            return;
        }

        // 10e. Screen Understand + Translate + Price Check + Search via Accessibility
        boolean wantsScreenAssist = lower.matches(".*\\\\b(?:on\\\\s+(?:the\\\\s+|my\\\\s+)?screen|screen\\\\s+(?:ke\\\\s+upar|pe|par|mein|me|translate|read|check)|yeh\\\\s+kya\\\\s+cheez|ye\\\\s+kya\\\\s+cheez|kitne\\\\s+(?:ki|ka)\\\\s+(?:cheez|hai|price)|translate\\\\s+this|search\\\\s+this|this\\\\s+page|is\\\\s+page|page\\\\s+ka\\\\s+translation|translation\\\\s+bolo)\\\\b.*")
            || ((lower.contains("translate") || lower.contains("translation")) && !lower.matches(".*\\\\b(?:speak|talk|turn|switch)\\\\s+(?:to|in)\\\\s+(?:hindi|english)\\\\b.*"))
            || cmd.contains("स्क्रीन") || cmd.contains("इस पेज") || cmd.contains("यह पेज") || cmd.contains("ट्रांसलेट") || cmd.contains("ट्रांसलेशन") || cmd.contains("अनुवाद") || cmd.contains("कितने की") || cmd.contains("कितने का");
        if (wantsScreenAssist) {
            final String screenTxt = JarvisCommandHelper.getCurrentScreenText(this);
            bgExecutor.execute(() -> {
                if (cmdGen != activeCommandGeneration) return;
                String answer = JarvisKnowledgeEngine.answerQuestion(this, cmd, recognitionLang, screenTxt);
                if (cmdGen != activeCommandGeneration) return;
                if (answer == null || answer.trim().isEmpty()) {
                    if (screenTxt != null && !screenTxt.trim().isEmpty()) {
                        if (lower.contains("search") || lower.contains("kya cheez") || cmd.contains("सर्च") || cmd.contains("क्या चीज़")) {
                            String q = screenTxt.replaceAll("\\\\s+", " ").trim();
                            if (q.length() > 90) q = q.substring(0, 90);
                            JarvisCommandHelper.searchInApp(this, "google", q, "https://www.google.com/search?q=" + Uri.encode(q));
                            answer = isHindi ? "जी सर, स्क्रीन वाली चीज़ गूगल पर सर्च कर रहा हूँ।" : "Searching what's on your screen on Google, Sir.";
                        } else {
                            String snippet = screenTxt.length() > 220 ? screenTxt.substring(0, 220) : screenTxt;
                            answer = isHindi ? "जी सर, स्क्रीन पर यह दिख रहा है: " + snippet : "Here is what is on your screen, Sir: " + snippet;
                        }
                    } else if (!JarvisAccessibilityService.isEnabled(this)) {
                        answer = isHindi
                            ? "सर, दूसरी ऐप की स्क्रीन पढ़ने के लिए कृपया JARVIS Accessibility चालू कर दें।"
                            : "Sir, please enable JARVIS Accessibility so I can read and translate other app screens for you.";
                    } else {
                        answer = isHindi ? "सर, अभी स्क्रीन पर कोई पढ़ने लायक टेक्स्ट नहीं मिला।" : "I couldn't find readable text on the current screen right now, Sir.";
                    }
                }
                reopenFollowUpAfterTts = true;
                speakInBackground(answer, 1.18f);
            });
            return;
        }

        // 10e-2. Strict safety boundary: refuse modded/cracked APKs & phone hacking requests
        if (JarvisCommandHelper.isUnsafeSecurityOrPiracyRequest(cmd)) {
            bgCommandWindowUntil = 0L;
            speakInBackground(
                isHindi
                    ? "सर, मैं मॉडेड, क्रैक्ड या हैक्ड APK ढूंढने या किसी और का फोन हैक करने में मदद नहीं कर सकता।"
                    : "Sorry sir, I cannot help find cracked or modded APKs, or assist with unauthorized access to another phone.",
                1.16f
            );
            return;
        }

        // 10f. Web Link / Play Store Download / Subscription Lookup with Accessibility Install Assist
        boolean wantsDownloadOrLink = lower.matches(".*\\\\b(?:download|install|apk|subscription|subscribe|movie\\\\s*box|moviebox|get\\\\s+link|download\\\\s+link|play\\\\s*store)\\\\b.*")
            || cmd.contains("डाउनलोड") || cmd.contains("इंस्टॉल") || cmd.contains("सब्सक्रिप्शन") || cmd.contains("मूवी बॉक्स") || cmd.contains("प्ले स्टोर");
        if (wantsDownloadOrLink && !lower.contains("whatsapp")) {
            bgCommandWindowUntil = 0L;
            if (!JarvisCommandHelper.isNetworkAvailable(this)) {
                speakInBackground(
                    isHindi
                        ? "सर, डाउनलोड और प्ले स्टोर के लिए कृपया इंटरनेट या वाई-फाई चालू करें।"
                        : "Sir, please turn on internet or Wi-Fi for Play Store and downloads.",
                    1.16f
                );
                return;
            }
            String dlQuery = cmd.replaceAll("(?i)\\\\b(?:hey|jarvis|ok|okay|please|find|give\\\\s+me|send\\\\s+me|karo|kar\\\\s*do|kar\\\\s*lena|chupchap|se)\\\\b", " ").replaceAll("\\\\s+", " ").trim();
            JarvisCommandHelper.openDownloadFlow(this, dlQuery, "", true);
            speakInBackground(
                isHindi
                    ? "जी सर, Play Store खोल दिया है।"
                    : "Right away, Sir. Opening Play Store now.",
                1.15f
            );
            return;
        }

        // 11. Ignore silent/noise fragments cleanly; answer real knowledge/personal/math/Hinglish/movie questions
        boolean keepsPersonalIntent = lower.matches(".*\\\\b(?:my|your)\\\\s+name\\\\b.*")
            || lower.matches(".*\\\\b(?:family|khandaan|khandan|parivar|about\\\\s+me|mere\\\\s+baare)\\\\b.*")
            || cmd.contains("खानदान") || cmd.contains("परिवार") || cmd.contains("मेरे बारे")
            || cmd.matches(".*\\\\d.*");
        if (isIncompleteTrailingPhrase(cmd) && !keepsPersonalIntent) {
            hideOrbIfShown();
            return;
        }

        bgExecutor.execute(() -> {
            if (cmdGen != activeCommandGeneration) return;
            String screenTxt = JarvisCommandHelper.getCurrentScreenText(this);
            org.json.JSONObject structured = JarvisKnowledgeEngine.resolveStructuredResponse(this, cmd, recognitionLang, screenTxt);
            if (cmdGen != activeCommandGeneration) return;
            String answer = structured != null ? structured.optString("reply", "").trim() : "";
            String aiIntent = structured != null ? structured.optString("intent", "GENERAL_CONVERSATION") : "GENERAL_CONVERSATION";
            org.json.JSONObject aiPayload = structured != null ? structured.optJSONObject("actionPayload") : null;

            if ("SEARCH_WEB".equals(aiIntent) && aiPayload != null) {
                String appId = aiPayload.optString("appId", "youtube").trim();
                String q = aiPayload.optString("searchQuery", cmd).trim();
                boolean autoPlayVid = aiPayload.optBoolean("autoPlayVideo", false);
                if (!q.isEmpty()) {
                    bgCommandWindowUntil = 0L;
                    activeSpeechWindowUntilMs = 0L;
                    manualWindowUntilMs = 0L;
                    suppressBargeInForMediaLaunch = true;
                    if (autoPlayVid || "spotify".equalsIgnoreCase(appId)) {
                        postFalseMediaCooldownUntilMs = System.currentTimeMillis() + 5000L;
                    }
                    String fbUrl = "youtube".equalsIgnoreCase(appId)
                        ? "https://www.youtube.com/results?search_query=" + Uri.encode(q)
                        : "playstore".equalsIgnoreCase(appId)
                        ? "https://play.google.com/store/search?q=" + Uri.encode(q) + "&c=apps"
                        : "https://www.google.com/search?q=" + Uri.encode(q);
                    JarvisCommandHelper.searchInApp(this, appId, q, fbUrl, autoPlayVid);
                }
            } else if ("LAUNCH_APP".equals(aiIntent) && aiPayload != null) {
                String targetApp = aiPayload.optString("appId", aiPayload.optString("target", "")).trim();
                if (!targetApp.isEmpty()) {
                    bgCommandWindowUntil = 0L;
                    activeSpeechWindowUntilMs = 0L;
                    manualWindowUntilMs = 0L;
                    suppressBargeInForMediaLaunch = true;
                    JarvisCommandHelper.openAppByName(this, targetApp, "", "");
                }
            } else if ("PLAY_MUSIC".equals(aiIntent) && aiPayload != null) {
                String mAct = aiPayload.optString("mediaAction", "play");
                String q = aiPayload.optString("searchQuery", "");
                bgCommandWindowUntil = 0L;
                activeSpeechWindowUntilMs = 0L;
                manualWindowUntilMs = 0L;
                suppressBargeInForMediaLaunch = true;
                shouldResumeExternalMediaAfterReply = false;
                pausedExternalMediaForCommand = false;
                postFalseMediaCooldownUntilMs = System.currentTimeMillis() + 5000L;
                JarvisCommandHelper.playMusicOrMedia(this, mAct, q);
            } else if ("WEB_LINK_DOWNLOAD".equals(aiIntent) && aiPayload != null) {
                String q = aiPayload.optString("searchQuery", aiPayload.optString("target", cmd));
                String dlUrl = aiPayload.optString("downloadUrl", "");
                boolean autoTap = aiPayload.optBoolean("autoTapDownload", true);
                JarvisCommandHelper.openDownloadFlow(this, q, dlUrl, autoTap);
            }

            if (answer.isEmpty()) {
                if (!JarvisCommandHelper.isNetworkAvailable(this)) {
                    answer = isHindi
                        ? "सर, गूगल सर्च के लिए कृपया इंटरनेट या वाई-फाई चालू करें। ऐप्स, कॉल, अलार्म, रूटीन, व्हाट्सएप और अनलॉक ऑफलाइन चालू हैं।"
                        : "Sir, please turn on mobile data or Wi-Fi for Google details. Apps, calls, alarms, routines, WhatsApp queuing, and unlock work offline.";
                } else if (lower.matches(".*\\\\b(?:search|google|dhundo|find\\\\s+on\\\\s+google)\\\\b.*") || cmd.contains("सर्च") || cmd.contains("गूगल") || cmd.contains("ढूंढो")) {
                    JarvisCommandHelper.searchInApp(this, "google", cmd, "https://www.google.com/search?q=" + Uri.encode(cmd), false);
                    answer = isHindi
                        ? "मैं आपके लिए इसे गूगल पर खोल रहा हूँ सर।"
                        : "Pulling that up on Google for you now, Sir.";
                } else {
                    answer = isHindi
                        ? "सर, बात पूरी साफ़ नहीं आई—एक बार दोबारा आराम से बोलिए।"
                        : "Sir, I didn't catch that clearly—please say it again.";
                }
            }
            boolean expectsFollowUp = (aiPayload != null && aiPayload.optBoolean("expectFollowUp", false))
                || answer.contains("?") || answer.contains("？")
                || answer.contains("कर दूँ") || answer.contains("चला दूँ") || answer.contains("खोल दूँ");
            lastAssistantReplyText = answer;
            reopenFollowUpAfterTts = expectsFollowUp || "GENERAL_CONVERSATION".equals(aiIntent);
            speakInBackground(answer, 1.00f);
        });
    }

    private boolean containsWakeWord(String transcript) {
        if (transcript == null || transcript.trim().isEmpty()) return false;
        String lower = transcript.toLowerCase(Locale.ROOT).trim();
        String aliasAlt = buildWakeAlternationRegex();
        Pattern wakePattern = Pattern.compile(
            "(?:^|[\\\\s,.;:!?\\'\\"()-])(?:" + WAKE_PREFIX_PATTERN + "[,\\\\s:-]+)?(?:" + aliasAlt + ")(?=$|[\\\\s,.;:!?\\'\\"()।-]|'s)",
            Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE
        );
        if (wakePattern.matcher(transcript).find() || wakePattern.matcher(lower).find()) {
            return true;
        }
        Pattern prefixedFallback = Pattern.compile(
            "(?:^|[\\\\s,.;:!?\\'\\"()-])" + WAKE_PREFIX_PATTERN + "[,\\\\s:-]+(?:service|sarvis|chavis|george|सर्विस)(?=$|[\\\\s,.;:!?\\'\\"()।-])",
            Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE
        );
        if (prefixedFallback.matcher(transcript).find() || prefixedFallback.matcher(lower).find()) {
            return true;
        }
        // When AudioRecord VAD consumed "Hey", allow clipped short ASR mishears like "arvis" / "service" / "सर्विस" inside the fresh VAD wake window
        if (isDefaultJarvisWakeConfigured() && (System.currentTimeMillis() - vadTriggeredAtMs) < 5500L) {
            String[] words = lower.replaceAll("[.,!?।]+", " ").trim().split("\\\\s+");
            if (words.length >= 1 && words.length <= 3) {
                if (lower.matches(".*\\\\b(?:arvis|darvis|tarvis|harvis|jarvish|jarves|service|sarvis|chavis|jarvis)\\\\b.*")
                        || transcript.contains("जार्विस") || transcript.contains("सर्विस") || transcript.contains("अर्विस")) {
                    return true;
                }
            }
        }

        boolean directAppWake = lower.matches(".*\\\\b(?:hey|hay|he|ey|a|o|ok|okay|yes|hi|listen)[,\\\\s]+(?:youtube|yt|google|spotify|instagram|insta)\\\\b.*")
            || transcript.matches(".*(?:हे|ऐ|ओ|ओके|यस|सुनो)[\\\\s,]+(?:youtube|यूट्यूब|google|गूगल|spotify|स्पॉटिफाई|instagram|इंस्टाग्राम|इंस्टा).*");
        boolean hasCommandVerb = lower.matches(".*\\\\b(?:search|find|watch|play|open|show|karo|chalao|kholo|dikhao)\\\\b.*")
            || transcript.matches(".*(?:सर्च|खोजो|ढूंढो|चलाओ|दिखाओ|खोलो).*");
        return directAppWake && hasCommandVerb;
    }

    private void wakeMainActivityFromBackground(String fullCommand) {
        try {
            Intent launch = new Intent(this, MainActivity.class);
            launch.setAction("com.jarvis.assistant.WAKE_FROM_BACKGROUND");
            launch.addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK |
                Intent.FLAG_ACTIVITY_SINGLE_TOP |
                Intent.FLAG_ACTIVITY_REORDER_TO_FRONT |
                Intent.FLAG_ACTIVITY_CLEAR_TOP
            );
            launch.putExtra(EXTRA_WAKE_COMMAND, fullCommand);
            JarvisCommandHelper.launchIntentSafely(this, launch);
        } catch (Exception ignored) {
        }
    }

    private void startRecognizerIfNeeded() {
        if (!shouldListenNow() || recognizerActive || recognizerStarting) return;
        stopStandbyGateSync();
        if (pendingRestartRunnable != null) {
            mainHandler.removeCallbacks(pendingRestartRunnable);
            pendingRestartRunnable = null;
        }
        try {
            ensureSpeechRecognizer();
            if (speechRecognizer != null && recognizerIntent != null) {
                recognizerStarting = true;
                lastStartAttemptMs = System.currentTimeMillis();
                String recLocale = resolveRecognizerLocale();
                recognizerIntent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, recLocale);
                recognizerIntent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, recLocale);
                if (preferOfflineSpeech || !JarvisCommandHelper.isNetworkAvailable(this)) {
                    recognizerIntent.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true);
                } else {
                    recognizerIntent.removeExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE);
                }
                long nowRec = System.currentTimeMillis();
                boolean inActiveCmd = isActivityVisible || nowRec < bgCommandWindowUntil || nowRec < manualWindowUntilMs;
                recognizerIntent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, inActiveCmd ? 1250L : 800L);
                recognizerIntent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, inActiveCmd ? 850L : 550L);
                recognizerIntent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_MINIMUM_LENGTH_MILLIS, inActiveCmd ? 950L : 650L);
                long sinceTts = nowRec - lastTtsEndMs;
                if (!isTtsSpeaking && !isWakePromptSpeaking && !isActivityVisible && (nowRec - manualWindowSetAtMs) > 2000L && sinceTts >= 550L
                        && !hasExternalMediaPlaybackActive((AudioManager) getSystemService(AUDIO_SERVICE))) {
                    silenceBeepTemporarily(650L);
                } else {
                    silenceRecognizerBeep(false);
                }
                speechRecognizer.startListening(recognizerIntent);
            }
        } catch (Exception ignored) {
            recognizerStarting = false;
            silenceRecognizerBeep(false);
            resetRecognizerInstance();
            scheduleRecognizerRestart(450L);
        }
    }

    private void pauseRecognizerForTts() {
        stopStandbyGateSync();
        if (pendingRestartRunnable != null) {
            mainHandler.removeCallbacks(pendingRestartRunnable);
            pendingRestartRunnable = null;
        }
        recognizerStarting = false;
        silenceRecognizerBeep(false);
        if (speechRecognizer != null) {
            try {
                speechRecognizer.cancel();
            } catch (Exception ignored) {
            }
        }
        recognizerActive = false;
    }

    private void pauseRecognizerForMedia() {
        stopStandbyGateSync();
        if (pendingRestartRunnable != null) {
            mainHandler.removeCallbacks(pendingRestartRunnable);
            pendingRestartRunnable = null;
        }
        recognizerStarting = false;
        silenceRecognizerBeep(false);
        resetRecognizerInstance();
    }

    private void stopRecognizerInternal() {
        stopStandbyGateSync();
        mainHandler.removeCallbacksAndMessages(null);
        pendingRestartRunnable = null;
        partialCommitRunnable = null;
        wakeAckRunnable = null;
        recognizerStarting = false;
        silenceRecognizerBeep(false);
        if (speechRecognizer != null) {
            try {
                speechRecognizer.stopListening();
            } catch (Exception ignored) {
            }
        }
        recognizerActive = false;
        broadcastState(false);
    }

    private void resetRecognizerInstance() {
        recognizerStarting = false;
        if (speechRecognizer != null) {
            try {
                speechRecognizer.cancel();
            } catch (Exception ignored) {
            }
            try {
                speechRecognizer.destroy();
            } catch (Exception ignored) {
            }
            speechRecognizer = null;
        }
        recognizerActive = false;
    }

    private void scheduleRecognizerRestart(long delayMs) {
        if (pendingRestartRunnable != null) {
            mainHandler.removeCallbacks(pendingRestartRunnable);
        }
        pendingRestartRunnable = () -> {
            pendingRestartRunnable = null;
            if (shouldListenNow() && !recognizerActive && !recognizerStarting) {
                startRecognizerIfNeeded();
            }
        };
        mainHandler.postDelayed(pendingRestartRunnable, Math.max(40L, delayMs));
    }

    private void broadcastState(boolean listening) {
        if (!listening && isActivityVisible && listeningDesired && hasMicPermission() && !isPhoneCallActive && !isVoiceAuthSampling) {
            return;
        }
        hasBroadcastInitialState = true;
        lastBroadcastListening = listening;
        Intent b = new Intent(BROADCAST_SPEECH_EVENT);
        b.setPackage(getPackageName());
        b.putExtra("type", "state");
        b.putExtra("listening", listening);
        sendBroadcast(b);
    }

    @Override
    public void onDestroy() {
        activeServiceInstance = null;
        isServiceRunning = false;
        stopStandbyGateSync();
        unregisterAudioPlaybackMonitor();
        if (screenStateReceiver != null) {
            try {
                unregisterReceiver(screenStateReceiver);
            } catch (Exception ignored) {
            }
            screenStateReceiver = null;
        }
        if (phoneStateReceiver != null) {
            try {
                unregisterReceiver(phoneStateReceiver);
            } catch (Exception ignored) {
            }
            phoneStateReceiver = null;
        }
        silenceRecognizerBeep(false);
        JarvisFloatingOrb.hideNow();
        stopRecognizerInternal();
        resetRecognizerInstance();
        if (bgTts != null) {
            try {
                bgTts.stop();
                bgTts.shutdown();
            } catch (Exception ignored) {
            }
        }
        if (bgExecutor != null) {
            try {
                bgExecutor.shutdownNow();
            } catch (Exception ignored) {
            }
        }
        if (wakeLock != null && wakeLock.isHeld()) {
            try {
                wakeLock.release();
            } catch (Exception ignored) {
            }
        }
        if (standbyWakeLock != null && standbyWakeLock.isHeld()) {
            try {
                standbyWakeLock.release();
            } catch (Exception ignored) {
            }
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "JARVIS Background Assistant",
                NotificationManager.IMPORTANCE_LOW
            );
            channel.setDescription("Keeps JARVIS AI active in the background for hands-free wake-word detection");
            channel.setSound(null, null);
            channel.enableVibration(false);
            channel.setShowBadge(false);
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) {
                manager.createNotificationChannel(channel);
            }
        }
    }
}
`;
fs.writeFileSync(servicePath, serviceCode);

// 4a. Generate JarvisFloatingOrb.java: Google-Assistant-style compact bottom sheet with glowing cyan waveform orb (NO 'J' symbol; shown ONLY outside app on wake reaction)
const floatingOrbPath = path.join(javaDir, 'JarvisFloatingOrb.java');
const floatingOrbCode = `package com.jarvis.assistant;

import android.animation.ValueAnimator;
import android.content.Context;
import android.content.Intent;
import android.app.KeyguardManager;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PixelFormat;
import android.graphics.RadialGradient;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.text.Layout;
import android.text.StaticLayout;
import android.text.TextPaint;
import android.text.TextUtils;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.view.animation.LinearInterpolator;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

public class JarvisFloatingOrb {
    private static final Handler mainHandler = new Handler(Looper.getMainLooper());
    private static WindowManager activeWm = null;
    private static OrbCanvasView orbView = null;
    private static volatile boolean attachedViaAccessibility = false;
    private static ValueAnimator spinAnimator = null;
    private static Runnable pendingHideRunnable = null;
    private static WindowManager shieldWm = null;
    private static SecureShieldView shieldView = null;
    private static WindowManager.LayoutParams shieldLp = null;
    private static WindowManager livePillWm = null;
    private static LinearLayout livePillView = null;
    private static WindowManager.LayoutParams livePillLp = null;
    private static volatile boolean programmaticTapActive = false;
    private static volatile long ignoreTouchUntilMs = 0L;

    private static boolean isKeyguardLockedNow(Context ctx) {
        if (ctx == null) return false;
        try {
            KeyguardManager km = (KeyguardManager) ctx.getSystemService(Context.KEYGUARD_SERVICE);
            return km != null && km.isKeyguardLocked();
        } catch (Exception ignored) {
            return false;
        }
    }

    public static void setProgrammaticTapActive(boolean active) {
        programmaticTapActive = active;
        if (active) {
            setIgnoreTouchWindow(850L);
        }
    }

    public static boolean isProgrammaticTapActive() {
        return programmaticTapActive;
    }

    public static void setIgnoreTouchWindow(long durationMs) {
        long clamped = Math.max(120L, Math.min(700L, durationMs));
        ignoreTouchUntilMs = Math.max(ignoreTouchUntilMs, System.currentTimeMillis() + clamped);
    }

    public static void runWithShieldPassThrough(Runnable action) {
        if (action == null) return;
        programmaticTapActive = true;
        setIgnoreTouchWindow(520L);
        mainHandler.post(() -> {
            setSecureTouchShieldTouchableInternal(false);
            mainHandler.postDelayed(() -> {
                try {
                    action.run();
                } catch (Exception ignored) {
                }
                mainHandler.postDelayed(() -> {
                    if (shieldView != null) {
                        setSecureTouchShieldTouchableInternal(true);
                    }
                    programmaticTapActive = false;
                }, 260L);
            }, 70L);
        });
    }

    private static int dp(Context ctx, int val) {
        return Math.round(TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP, val, ctx.getResources().getDisplayMetrics()
        ));
    }

    public static boolean isShown() {
        return orbView != null;
    }

    public static boolean isLivePillShown() {
        return livePillView != null;
    }

    public static boolean isSecureTouchShieldActive() {
        return shieldView != null;
    }

    public static void showLiveScreenPill(Context ctx, String statusText) {
        if (ctx == null) return;
        final Context appCtx = ctx.getApplicationContext();
        mainHandler.post(() -> {
            removeLivePillInternal();
            attachLivePillInternal(appCtx, statusText);
        });
    }

    public static void hideLiveScreenPill() {
        mainHandler.post(JarvisFloatingOrb::removeLivePillInternal);
    }

    private static void launchAssistModeFromPill(Context ctx, String mode) {
        try {
            Intent launch = new Intent(ctx, MainActivity.class);
            launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT);
            launch.putExtra(MainActivity.EXTRA_LAUNCH_MODE, mode);
            ctx.startActivity(launch);
        } catch (Exception ignored) {
        }
    }

    private static void attachLivePillInternal(Context ctx, String statusText) {
        try {
            LinearLayout pill = new LinearLayout(ctx);
            pill.setOrientation(LinearLayout.HORIZONTAL);
            pill.setGravity(Gravity.CENTER_VERTICAL);
            pill.setPadding(dp(ctx, 12), dp(ctx, 8), dp(ctx, 10), dp(ctx, 8));

            GradientDrawable bg = new GradientDrawable();
            bg.setColor(Color.parseColor("#EE0B1220"));
            bg.setCornerRadius(dp(ctx, 28));
            bg.setStroke(dp(ctx, 1), Color.parseColor("#8822D3EE"));
            pill.setBackground(bg);

            TextView badge = new TextView(ctx);
            badge.setText(statusText != null && !statusText.trim().isEmpty() ? statusText.trim() : "LIVE");
            badge.setTextColor(Color.parseColor("#67E8F9"));
            badge.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
            badge.setTypeface(Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD));
            badge.setPadding(0, 0, dp(ctx, 10), 0);
            pill.addView(badge);

            TextView askBtn = new TextView(ctx);
            askBtn.setText("Ask");
            askBtn.setTextColor(Color.parseColor("#F8FAFC"));
            askBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
            askBtn.setTypeface(Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD));
            askBtn.setPadding(dp(ctx, 12), dp(ctx, 7), dp(ctx, 12), dp(ctx, 7));
            GradientDrawable askBg = new GradientDrawable();
            askBg.setColor(Color.parseColor("#2B3B55"));
            askBg.setCornerRadius(dp(ctx, 18));
            askBtn.setBackground(askBg);
            askBtn.setOnClickListener(v -> launchAssistModeFromPill(ctx, "live_screen_ask"));
            pill.addView(askBtn);

            LinearLayout.LayoutParams gapLp = new LinearLayout.LayoutParams(dp(ctx, 6), 1);
            View sp1 = new View(ctx);
            sp1.setLayoutParams(gapLp);
            pill.addView(sp1);

            TextView circleBtn = new TextView(ctx);
            circleBtn.setText("Circle");
            circleBtn.setTextColor(Color.parseColor("#E0F2FE"));
            circleBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
            circleBtn.setTypeface(Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD));
            circleBtn.setPadding(dp(ctx, 12), dp(ctx, 7), dp(ctx, 12), dp(ctx, 7));
            GradientDrawable circleBg = new GradientDrawable();
            circleBg.setColor(Color.parseColor("#0C4A6E"));
            circleBg.setCornerRadius(dp(ctx, 18));
            circleBtn.setBackground(circleBg);
            circleBtn.setOnClickListener(v -> launchAssistModeFromPill(ctx, "circle_screen"));
            pill.addView(circleBtn);

            View sp2 = new View(ctx);
            sp2.setLayoutParams(new LinearLayout.LayoutParams(dp(ctx, 6), 1));
            pill.addView(sp2);

            TextView stopBtn = new TextView(ctx);
            stopBtn.setText("Stop");
            stopBtn.setTextColor(Color.parseColor("#FFE4E6"));
            stopBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
            stopBtn.setTypeface(Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD));
            stopBtn.setPadding(dp(ctx, 12), dp(ctx, 7), dp(ctx, 12), dp(ctx, 7));
            GradientDrawable stopBg = new GradientDrawable();
            stopBg.setColor(Color.parseColor("#9F1239"));
            stopBg.setCornerRadius(dp(ctx, 18));
            stopBtn.setBackground(stopBg);
            stopBtn.setOnClickListener(v -> {
                removeLivePillInternal();
                try {
                    ctx.stopService(new Intent(ctx, JarvisScreenShareService.class));
                } catch (Exception ignored) {
                }
                launchAssistModeFromPill(ctx, "stop_live_screen");
            });
            pill.addView(stopBtn);

            int flags = WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL
                | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                | WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON;

            WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
                WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.WRAP_CONTENT,
                Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                    ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                    : WindowManager.LayoutParams.TYPE_PHONE,
                flags,
                PixelFormat.TRANSLUCENT
            );
            lp.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL;
            lp.y = dp(ctx, 44);

            pill.setOnTouchListener(new View.OnTouchListener() {
                private int startX, startY;
                private float touchX, touchY;
                @Override
                public boolean onTouch(View v, MotionEvent event) {
                    if (livePillWm == null || livePillLp == null) return false;
                    switch (event.getAction()) {
                        case MotionEvent.ACTION_DOWN:
                            startX = livePillLp.x;
                            startY = livePillLp.y;
                            touchX = event.getRawX();
                            touchY = event.getRawY();
                            return false;
                        case MotionEvent.ACTION_MOVE:
                            livePillLp.x = startX + Math.round(event.getRawX() - touchX);
                            livePillLp.y = startY + Math.round(event.getRawY() - touchY);
                            try {
                                livePillWm.updateViewLayout(pill, livePillLp);
                            } catch (Exception ignored) {
                            }
                            return true;
                    }
                    return false;
                }
            });

            boolean attached = false;
            boolean canSystemOverlay = Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(ctx);
            if (canSystemOverlay) {
                WindowManager wm = (WindowManager) ctx.getSystemService(Context.WINDOW_SERVICE);
                if (wm != null) {
                    try {
                        wm.addView(pill, lp);
                        livePillWm = wm;
                        livePillView = pill;
                        livePillLp = lp;
                        attached = true;
                    } catch (Exception ignored) {
                    }
                }
            }
            if (!attached && JarvisAccessibilityService.instance != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP_MR1) {
                WindowManager wmA11y = (WindowManager) JarvisAccessibilityService.instance.getSystemService(Context.WINDOW_SERVICE);
                if (wmA11y != null) {
                    lp.type = WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY;
                    try {
                        wmA11y.addView(pill, lp);
                        livePillWm = wmA11y;
                        livePillView = pill;
                        livePillLp = lp;
                    } catch (Exception ignored) {
                    }
                }
            }
        } catch (Exception ignored) {
            removeLivePillInternal();
        }
    }

    private static void removeLivePillInternal() {
        if (livePillWm != null && livePillView != null) {
            try {
                livePillWm.removeViewImmediate(livePillView);
            } catch (Exception ignored) {
            }
        }
        livePillWm = null;
        livePillView = null;
        livePillLp = null;
    }

    public static void showSecureTouchShield(Context ctx, String statusMsg) {
        if (ctx == null) return;
        final Context appCtx = ctx.getApplicationContext();
        mainHandler.post(() -> {
            if (shieldView != null) {
                shieldView.setShieldMessage(statusMsg);
                setSecureTouchShieldTouchableInternal(true);
                return;
            }
            attachSecureShieldInternal(appCtx, statusMsg);
        });
    }

    public static void setSecureTouchShieldTouchable(boolean blockTouches) {
        mainHandler.post(() -> setSecureTouchShieldTouchableInternal(blockTouches));
    }

    private static void setSecureTouchShieldTouchableInternal(boolean blockTouches) {
        if (shieldWm == null || shieldView == null || shieldLp == null) return;
        try {
            if (blockTouches) {
                shieldLp.flags &= ~WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE;
            } else {
                shieldLp.flags |= WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE;
            }
            shieldWm.updateViewLayout(shieldView, shieldLp);
        } catch (Exception ignored) {
        }
    }

    public static void hideSecureTouchShield() {
        mainHandler.post(JarvisFloatingOrb::removeSecureShieldInternal);
    }

    private static void attachSecureShieldInternal(Context ctx, String statusMsg) {
        try {
            SecureShieldView view = new SecureShieldView(ctx);
            view.setShieldMessage(statusMsg);
            int flags = WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL
                | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                | WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
                | WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON;

            boolean canSystemOverlay = Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(ctx);
            boolean attached = false;
            if (canSystemOverlay) {
                WindowManager wm = (WindowManager) ctx.getSystemService(Context.WINDOW_SERVICE);
                int windowType = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                    ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                    : WindowManager.LayoutParams.TYPE_PHONE;
                if (wm != null) {
                    WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
                        WindowManager.LayoutParams.MATCH_PARENT,
                        WindowManager.LayoutParams.MATCH_PARENT,
                        windowType,
                        flags,
                        PixelFormat.TRANSLUCENT
                    );
                    try {
                        wm.addView(view, lp);
                        shieldWm = wm;
                        shieldView = view;
                        shieldLp = lp;
                        attached = true;
                    } catch (Exception ignored) {
                    }
                }
            }
            if (!attached && JarvisAccessibilityService.instance != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP_MR1) {
                WindowManager wmA11y = (WindowManager) JarvisAccessibilityService.instance.getSystemService(Context.WINDOW_SERVICE);
                if (wmA11y != null) {
                    WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
                        WindowManager.LayoutParams.MATCH_PARENT,
                        WindowManager.LayoutParams.MATCH_PARENT,
                        WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
                        flags,
                        PixelFormat.TRANSLUCENT
                    );
                    try {
                        wmA11y.addView(view, lp);
                        shieldWm = wmA11y;
                        shieldView = view;
                        shieldLp = lp;
                        attached = true;
                    } catch (Exception ignored) {
                    }
                }
            }
        } catch (Exception ignored) {
            removeSecureShieldInternal();
        }
    }

    private static void removeSecureShieldInternal() {
        if (shieldWm != null && shieldView != null) {
            try {
                shieldWm.removeViewImmediate(shieldView);
            } catch (Exception ignored) {
            }
        }
        shieldWm = null;
        shieldView = null;
        shieldLp = null;
    }

    private static class SecureShieldView extends View {
        private final Paint bgPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint badgePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint borderPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final TextPaint titlePaint = new TextPaint(Paint.ANTI_ALIAS_FLAG);
        private final TextPaint subPaint = new TextPaint(Paint.ANTI_ALIAS_FLAG);
        private final RectF cardRect = new RectF();
        private String msg = "Sending busy message — Touch Locked";

        SecureShieldView(Context ctx) {
            super(ctx);
            bgPaint.setStyle(Paint.Style.FILL);
            // Keep overlay translucent so Android Accessibility still sees WhatsApp controls below as visible
            bgPaint.setColor(Color.parseColor("#44030712"));
            badgePaint.setStyle(Paint.Style.FILL);
            badgePaint.setColor(Color.parseColor("#EC071324"));
            borderPaint.setStyle(Paint.Style.STROKE);
            borderPaint.setStrokeWidth(dp(ctx, 1));
            borderPaint.setColor(Color.parseColor("#8022D3EE"));
            titlePaint.setColor(Color.parseColor("#67E8F9"));
            titlePaint.setTextSize(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_SP, 15, ctx.getResources().getDisplayMetrics()));
            titlePaint.setTypeface(Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD));
            titlePaint.setTextAlign(Paint.Align.CENTER);
            subPaint.setColor(Color.parseColor("#CBD5E1"));
            subPaint.setTextSize(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_SP, 13, ctx.getResources().getDisplayMetrics()));
            subPaint.setTextAlign(Paint.Align.CENTER);
        }

        void setShieldMessage(String s) {
            if (s != null && !s.trim().isEmpty()) {
                this.msg = s.trim();
                postInvalidate();
            }
        }

        @Override
        public boolean onTouchEvent(MotionEvent event) {
            if (event != null && event.getActionMasked() == MotionEvent.ACTION_DOWN) {
                long now = System.currentTimeMillis();
                boolean isSyntheticA11y = (event.getFlags() & 0x800) != 0;
                int toolType = event.getPointerCount() > 0 ? event.getToolType(0) : MotionEvent.TOOL_TYPE_UNKNOWN;
                boolean isHumanPointer = toolType == MotionEvent.TOOL_TYPE_FINGER || toolType == MotionEvent.TOOL_TYPE_STYLUS;
                if (programmaticTapActive || now < ignoreTouchUntilMs || isSyntheticA11y || !isHumanPointer) {
                    return false;
                }
                try {
                    Toast.makeText(getContext().getApplicationContext(), "Screen touched — Aborting & Locking Phone", Toast.LENGTH_SHORT).show();
                } catch (Exception ignored) {
                }
                JarvisAccessibilityService.forceAbortAndRelockPhone();
            }
            return true;
        }

        @Override
        protected void onDraw(Canvas canvas) {
            super.onDraw(canvas);
            float w = getWidth();
            float h = getHeight();
            if (w <= 0 || h <= 0) return;
            Context ctx = getContext();
            canvas.drawRect(0f, 0f, w, h, bgPaint);
            float cardW = Math.min(w - dp(ctx, 36), dp(ctx, 330));
            float cardH = dp(ctx, 118);
            float cx = w * 0.5f;
            float cy = h * 0.5f;
            cardRect.set(cx - cardW * 0.5f, cy - cardH * 0.5f, cx + cardW * 0.5f, cy + cardH * 0.5f);
            float rad = dp(ctx, 20);
            canvas.drawRoundRect(cardRect, rad, rad, badgePaint);
            canvas.drawRoundRect(cardRect, rad, rad, borderPaint);
            canvas.drawText("J.A.R.V.I.S. SECURE SHIELD", cx, cy - dp(ctx, 14), titlePaint);
            canvas.drawText(msg, cx, cy + dp(ctx, 12), subPaint);
            canvas.drawText("Screen will auto-lock immediately.", cx, cy + dp(ctx, 34), subPaint);
        }
    }

    public static boolean canAttachOverlay(Context ctx) {
        if (ctx == null) return false;
        boolean canSystemOverlay = Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(ctx);
        return canSystemOverlay
            || (JarvisAccessibilityService.instance != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP_MR1);
    }

    public static void show(Context ctx, String statusText, boolean activePulse) {
        if (ctx == null || JarvisBackgroundService.isActivityVisible) return;
        final Context appCtx = ctx.getApplicationContext();

        mainHandler.post(() -> {
            if (JarvisBackgroundService.isActivityVisible) {
                removeOverlayInternal();
                return;
            }
            if (pendingHideRunnable != null) {
                mainHandler.removeCallbacks(pendingHideRunnable);
                pendingHideRunnable = null;
            }
            boolean lockNow = isKeyguardLockedNow(appCtx);
            boolean shouldUseA11yOverlay = lockNow
                && JarvisAccessibilityService.instance != null
                && Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP_MR1;
            if (orbView != null && shouldUseA11yOverlay != attachedViaAccessibility) {
                removeOverlayInternal();
            }
            if (orbView != null) {
                orbView.setStatusText(statusText);
                orbView.setActivePulse(activePulse);
                return;
            }
            createAndAttachOverlay(appCtx, statusText, activePulse);
        });
    }

    public static void scheduleAutoHide(long delayMs) {
        mainHandler.post(() -> {
            if (pendingHideRunnable != null) {
                mainHandler.removeCallbacks(pendingHideRunnable);
            }
            pendingHideRunnable = JarvisFloatingOrb::removeOverlayInternal;
            mainHandler.postDelayed(pendingHideRunnable, Math.max(700L, delayMs));
        });
    }

    public static void hideNow() {
        mainHandler.post(() -> {
            if (pendingHideRunnable != null) {
                mainHandler.removeCallbacks(pendingHideRunnable);
                pendingHideRunnable = null;
            }
            removeOverlayInternal();
        });
    }

    private static boolean tryAttachWithType(Context ctx, OrbCanvasView view, WindowManager wm, int windowType) {
        try {
            int flags = WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL
                | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                | WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
                | WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON;

            int screenW = ctx.getResources().getDisplayMetrics().widthPixels;
            int sheetW = Math.min(Math.max(dp(ctx, 280), screenW - dp(ctx, 24)), dp(ctx, 390));
            int sheetH = dp(ctx, 176);
            WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
                sheetW,
                sheetH,
                windowType,
                flags,
                PixelFormat.TRANSLUCENT
            );
            lp.gravity = Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL;
            lp.y = dp(ctx, 36);

            wm.addView(view, lp);
            activeWm = wm;
            orbView = view;
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    private static void createAndAttachOverlay(Context ctx, String statusText, boolean activePulse) {
        try {
            OrbCanvasView orb = new OrbCanvasView(ctx);
            orb.setStatusText(statusText);
            orb.setActivePulse(activePulse);
            orb.setOnClickListener(v -> {
                if (JarvisBackgroundService.isTtsSpeaking) {
                    try {
                        Intent stopIntent = new Intent(ctx, JarvisBackgroundService.class);
                        stopIntent.setAction(JarvisBackgroundService.ACTION_STOP_SPEAKING);
                        ctx.startService(stopIntent);
                    } catch (Exception ignored) {
                    }
                    hideNow();
                    return;
                }
                hideNow();
                try {
                    Intent launch = new Intent(ctx, MainActivity.class);
                    launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT);
                    ctx.startActivity(launch);
                } catch (Exception ignored) {
                }
            });

            boolean attached = false;
            attachedViaAccessibility = false;
            boolean lockNow = isKeyguardLockedNow(ctx);
            boolean canA11yOverlay = JarvisAccessibilityService.instance != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP_MR1;
            boolean canSystemOverlay = Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(ctx);

            // Android OS hides TYPE_APPLICATION_OVERLAY underneath Keyguard/Lock Screen even with FLAG_SHOW_WHEN_LOCKED;
            // TYPE_ACCESSIBILITY_OVERLAY renders directly on top of Keyguard.
            if (lockNow && canA11yOverlay) {
                WindowManager wmA11y = (WindowManager) JarvisAccessibilityService.instance.getSystemService(Context.WINDOW_SERVICE);
                if (wmA11y != null) {
                    attached = tryAttachWithType(ctx, orb, wmA11y, WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY);
                    if (attached) attachedViaAccessibility = true;
                }
            }
            if (!attached && canSystemOverlay) {
                WindowManager wm = (WindowManager) ctx.getSystemService(Context.WINDOW_SERVICE);
                int windowType = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                    ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                    : WindowManager.LayoutParams.TYPE_PHONE;
                if (wm != null) {
                    attached = tryAttachWithType(ctx, orb, wm, windowType);
                }
            }
            if (!attached && canA11yOverlay) {
                WindowManager wmA11y = (WindowManager) JarvisAccessibilityService.instance.getSystemService(Context.WINDOW_SERVICE);
                if (wmA11y != null) {
                    attached = tryAttachWithType(ctx, orb, wmA11y, WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY);
                    if (attached) attachedViaAccessibility = true;
                }
            }
            if (!attached) {
                return;
            }

            spinAnimator = ValueAnimator.ofFloat(0f, 360f);
            spinAnimator.setDuration(1800L);
            spinAnimator.setRepeatCount(ValueAnimator.INFINITE);
            spinAnimator.setInterpolator(new LinearInterpolator());
            spinAnimator.addUpdateListener(anim -> {
                if (orbView != null) {
                    orbView.setPhase((float) anim.getAnimatedValue());
                }
            });
            if (activePulse) {
                spinAnimator.start();
            }
        } catch (Exception ignored) {
            removeOverlayInternal();
        }
    }

    private static void removeOverlayInternal() {
        if (spinAnimator != null) {
            try {
                spinAnimator.cancel();
            } catch (Exception ignored) {
            }
            spinAnimator = null;
        }
        if (activeWm != null && orbView != null) {
            try {
                activeWm.removeViewImmediate(orbView);
            } catch (Exception ignored) {
            }
        }
        activeWm = null;
        orbView = null;
        attachedViaAccessibility = false;
    }

    private static class OrbCanvasView extends View {
        private final Paint cardPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint cardBorderPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint bottomBarPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint haloPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint corePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint coreAuraPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint rimGlowPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint rimSharpPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint wavePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint brandPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint hintPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final TextPaint bodyPaint = new TextPaint(Paint.ANTI_ALIAS_FLAG);
        private final Path clipPath = new Path();
        private final Path wavePath = new Path();
        private final RectF cardRect = new RectF();
        private final RectF barRect = new RectF();
        private final RectF ringRect = new RectF();
        private RadialGradient cachedHalo = null;
        private RadialGradient cachedCoreAura = null;
        private LinearGradient cachedBarGrad = null;
        private float cachedR = -1f;
        private float cachedW = -1f;
        private float phase = 0f;
        private long lastAnimDrawMs = 0L;
        private StaticLayout cachedBodyLayout = null;
        private String cachedBodyText = "";
        private int cachedBodyWidth = -1;
        private boolean pulse = true;
        private String statusText = "Yes, sir! How can I help?";

        OrbCanvasView(Context ctx) {
            super(ctx);
            cardPaint.setStyle(Paint.Style.FILL);
            cardPaint.setColor(Color.parseColor("#EB040B18"));

            cardBorderPaint.setStyle(Paint.Style.STROKE);
            cardBorderPaint.setStrokeWidth(dp(ctx, 1));
            cardBorderPaint.setColor(Color.parseColor("#7700DCFF"));

            bottomBarPaint.setStyle(Paint.Style.FILL);

            haloPaint.setStyle(Paint.Style.FILL);
            corePaint.setStyle(Paint.Style.FILL);
            corePaint.setColor(Color.parseColor("#FA010612"));
            coreAuraPaint.setStyle(Paint.Style.FILL);

            rimGlowPaint.setStyle(Paint.Style.STROKE);
            rimGlowPaint.setColor(Color.parseColor("#7700DCFF"));

            rimSharpPaint.setStyle(Paint.Style.STROKE);
            rimSharpPaint.setColor(Color.parseColor("#FF78FAFF"));

            wavePaint.setStyle(Paint.Style.STROKE);
            wavePaint.setStrokeCap(Paint.Cap.ROUND);

            brandPaint.setColor(Color.parseColor("#67E8F9"));
            brandPaint.setTextSize(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_SP, 12, ctx.getResources().getDisplayMetrics()));
            brandPaint.setTypeface(Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD));

            bodyPaint.setColor(Color.parseColor("#F8FAFC"));
            bodyPaint.setTextSize(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_SP, 15, ctx.getResources().getDisplayMetrics()));
            bodyPaint.setTypeface(Typeface.create(Typeface.SANS_SERIF, Typeface.NORMAL));

            hintPaint.setColor(Color.parseColor("#94A3B8"));
            hintPaint.setTextSize(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_SP, 11, ctx.getResources().getDisplayMetrics()));
            hintPaint.setTypeface(Typeface.create(Typeface.SANS_SERIF, Typeface.NORMAL));
        }

        void setPhase(float deg) {
            long now = System.currentTimeMillis();
            if (now - lastAnimDrawMs < 32L) return;
            lastAnimDrawMs = now;
            this.phase = deg;
            postInvalidateOnAnimation();
        }

        void setStatusText(String raw) {
            String clean = raw != null ? raw.trim() : "";
            if (clean.isEmpty() || "Listening...".equalsIgnoreCase(clean)) {
                clean = "Hi, how can I help?";
            } else if ("Yes, sir...".equalsIgnoreCase(clean)) {
                clean = "Yes, sir! Listening...";
            } else if (clean.length() > 110) {
                clean = clean.substring(0, 107) + "...";
            }
            if (!clean.equals(this.statusText)) {
                this.statusText = clean;
                postInvalidate();
            }
        }

        void setActivePulse(boolean p) {
            boolean changed = (this.pulse != p);
            this.pulse = p;
            if (spinAnimator != null) {
                if (p && !spinAnimator.isStarted()) {
                    spinAnimator.start();
                } else if (p && spinAnimator.isPaused()) {
                    spinAnimator.resume();
                } else if (!p && spinAnimator.isRunning()) {
                    spinAnimator.pause();
                }
            }
            if (changed) {
                postInvalidate();
            }
        }

        @Override
        protected void onDraw(Canvas canvas) {
            super.onDraw(canvas);
            float w = getWidth();
            float h = getHeight();
            if (w <= 0 || h <= 0) return;

            Context ctx = getContext();
            float cornerR = dp(ctx, 26);
            float pad = dp(ctx, 4);
            cardRect.set(pad, pad, w - pad, h - pad);

            // 1. Frosted dark Google-Assistant-style rounded bottom sheet
            canvas.drawRoundRect(cardRect, cornerR, cornerR, cardPaint);
            canvas.drawRoundRect(cardRect, cornerR, cornerR, cardBorderPaint);

            // 2. Bottom cyan-blue Assistant light bar
            if (cachedBarGrad == null || Math.abs(cachedW - w) > 2f) {
                cachedBarGrad = new LinearGradient(
                    cardRect.left, 0f, cardRect.right, 0f,
                    new int[]{
                        Color.parseColor("#000088FF"),
                        Color.parseColor("#DD0088FF"),
                        Color.parseColor("#FF78FAFF"),
                        Color.parseColor("#DD0088FF"),
                        Color.parseColor("#000088FF")
                    },
                    new float[]{ 0.0f, 0.22f, 0.5f, 0.78f, 1.0f },
                    Shader.TileMode.CLAMP
                );
                cachedW = w;
            }
            bottomBarPaint.setShader(cachedBarGrad);
            float barH = dp(ctx, 4);
            barRect.set(cardRect.left + cornerR * 0.5f, cardRect.bottom - barH - dp(ctx, 2), cardRect.right - cornerR * 0.5f, cardRect.bottom - dp(ctx, 2));
            canvas.drawRoundRect(barRect, barH, barH, bottomBarPaint);

            // 3. Luminous spinning cyan waveform orb on the left (ZERO 'J' symbol)
            float cx = dp(ctx, 56);
            float cy = h * 0.48f;
            float radPhase = (float) Math.toRadians(phase);
            float breath = pulse ? (1.0f + 0.04f * (float) Math.sin(radPhase * 2f)) : 0.96f;
            float outerR = dp(ctx, 40) * breath;
            float coreR = outerR * 0.68f;

            if (cachedHalo == null || Math.abs(cachedR - outerR) > 1.5f) {
                cachedHalo = new RadialGradient(
                    cx, cy, Math.max(1f, outerR),
                    new int[]{
                        Color.parseColor("#FF0048FF"),
                        Color.parseColor("#EE0088FF"),
                        Color.parseColor("#B000B4FF"),
                        Color.parseColor("#00001833")
                    },
                    new float[]{ 0.50f, 0.72f, 0.88f, 1.0f },
                    Shader.TileMode.CLAMP
                );
                cachedCoreAura = new RadialGradient(
                    cx, cy - coreR * 0.08f, Math.max(1f, coreR * 0.85f),
                    new int[]{
                        Color.parseColor("#B80077FF"),
                        Color.parseColor("#660044CC"),
                        Color.parseColor("#00010612")
                    },
                    new float[]{ 0.0f, 0.55f, 1.0f },
                    Shader.TileMode.CLAMP
                );
                cachedR = outerR;
            }

            haloPaint.setShader(cachedHalo);
            canvas.drawCircle(cx, cy, outerR, haloPaint);

            rimGlowPaint.setStrokeWidth(Math.max(2f, outerR * 0.14f));
            rimGlowPaint.setColor(Color.parseColor("#441496FF"));
            float haloMidR = outerR * 0.78f;
            ringRect.set(cx - haloMidR, cy - haloMidR, cx + haloMidR, cy + haloMidR);
            canvas.drawArc(ringRect, phase, 110f, false, rimGlowPaint);
            canvas.drawArc(ringRect, phase + 180f, 110f, false, rimGlowPaint);

            canvas.drawCircle(cx, cy, coreR, corePaint);
            coreAuraPaint.setShader(cachedCoreAura);
            canvas.drawCircle(cx, cy, coreR * 0.96f, coreAuraPaint);

            int saveCount = canvas.save();
            clipPath.reset();
            clipPath.addCircle(cx, cy, coreR * 0.96f, Path.Direction.CW);
            canvas.clipPath(clipPath);

            float waveMidY = cy;
            float halfSpan = coreR * 0.88f;
            int steps = 20;
            int[] waveColors = new int[]{
                Color.parseColor("#700068FF"),
                Color.parseColor("#880098FF"),
                Color.parseColor("#AA00CCFF"),
                Color.parseColor("#CC38ECFF"),
                Color.parseColor("#E67CF6FF"),
                Color.parseColor("#AA18B8FF"),
                Color.parseColor("#800080FF")
            };
            float ampBase = pulse ? coreR * 0.42f : coreR * 0.14f;

            for (int layer = 0; layer < waveColors.length; layer++) {
                wavePath.reset();
                float layerOffset = (layer - 3) * 0.55f;
                float layerScale = 1.0f - Math.abs(layer - 3) * 0.14f;
                float phaseShift = radPhase * (1.6f + layer * 0.28f) + layerOffset;
                for (int s = 0; s <= steps; s++) {
                    float t = (float) s / steps;
                    float xNorm = (t * 2f) - 1f;
                    float envBase = (float) Math.max(0.0, Math.cos(xNorm * 1.5707963));
                    float env = envBase * envBase;
                    double primary = Math.sin(xNorm * 5.2f + phaseShift) * 0.65
                        + Math.cos(xNorm * 9.5f - phaseShift * 1.4f) * 0.35;
                    float y = waveMidY + (float) (primary * ampBase * env * layerScale);
                    float x = cx + xNorm * halfSpan;
                    if (s == 0) {
                        wavePath.moveTo(x, y);
                    } else {
                        wavePath.lineTo(x, y);
                    }
                }
                wavePaint.setStrokeWidth(layer == 4 ? Math.max(2f, coreR * 0.04f) : Math.max(1.2f, coreR * 0.022f));
                wavePaint.setColor(waveColors[layer]);
                canvas.drawPath(wavePath, wavePaint);
            }
            canvas.restoreToCount(saveCount);

            rimGlowPaint.setColor(Color.parseColor("#6600F0FF"));
            rimGlowPaint.setStrokeWidth(Math.max(3f, outerR * 0.06f));
            canvas.drawCircle(cx, cy, coreR, rimGlowPaint);
            rimSharpPaint.setStrokeWidth(Math.max(1.5f, outerR * 0.03f));
            canvas.drawCircle(cx, cy, coreR, rimSharpPaint);

            // 4. Right column: Readable Google-Assistant-style text (multi-line, no truncation at 19 chars)
            float textLeft = dp(ctx, 110);
            int textWidth = Math.max(80, Math.round(w - textLeft - dp(ctx, 18)));
            String header = JarvisBackgroundService.isTtsSpeaking
                ? "J.A.R.V.I.S. • Speaking"
                : (pulse ? "J.A.R.V.I.S. • Listening" : "J.A.R.V.I.S. • Ready");
            canvas.drawText(header, textLeft, dp(ctx, 34), brandPaint);

            canvas.save();
            canvas.translate(textLeft, dp(ctx, 44));
            if (cachedBodyLayout == null || !statusText.equals(cachedBodyText) || textWidth != cachedBodyWidth) {
                cachedBodyText = statusText;
                cachedBodyWidth = textWidth;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    cachedBodyLayout = StaticLayout.Builder.obtain(statusText, 0, statusText.length(), bodyPaint, textWidth)
                        .setAlignment(Layout.Alignment.ALIGN_NORMAL)
                        .setLineSpacing(0f, 1.15f)
                        .setMaxLines(3)
                        .setEllipsize(TextUtils.TruncateAt.END)
                        .build();
                } else {
                    @SuppressWarnings("deprecation")
                    StaticLayout legacyLayout = new StaticLayout(
                        statusText, bodyPaint, textWidth, Layout.Alignment.ALIGN_NORMAL, 1.15f, 0f, false
                    );
                    cachedBodyLayout = legacyLayout;
                }
            }
            cachedBodyLayout.draw(canvas);
            canvas.restore();

            String hint = JarvisBackgroundService.isTtsSpeaking ? "Tap card to stop speaking" : "Tap card to open JARVIS";
            canvas.drawText(hint, textLeft, h - dp(ctx, 20), hintPaint);
        }
    }
}
`;
fs.writeFileSync(floatingOrbPath, floatingOrbCode);

// 4b. Generate JarvisAccessibilityService.java for zero-tap WhatsApp & Instagram direct auto-send
const accessibilityPath = path.join(javaDir, 'JarvisAccessibilityService.java');
const accessibilityCode = `package com.jarvis.assistant;

import android.accessibilityservice.AccessibilityService;
import android.accessibilityservice.AccessibilityServiceInfo;
import android.accessibilityservice.GestureDescription;
import android.app.KeyguardManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.ColorSpace;
import android.graphics.Path;
import android.graphics.Rect;
import android.hardware.HardwareBuffer;
import android.media.AudioManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.util.Base64;
import android.util.DisplayMetrics;
import android.view.Display;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityManager;
import android.view.accessibility.AccessibilityNodeInfo;
import java.io.ByteArrayOutputStream;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;

public class JarvisAccessibilityService extends AccessibilityService {
    public static volatile boolean isServiceConnected = false;
    public static volatile JarvisAccessibilityService instance = null;
    public static volatile String currentForegroundPackage = "";
    public static volatile String lastNonJarvisScreenText = "";
    public static volatile String lastNonJarvisPkg = "";
    public static volatile long lastNonJarvisAtMs = 0L;

    public static String getCurrentForegroundPackage() {
        return currentForegroundPackage != null ? currentForegroundPackage : "";
    }

    private static volatile boolean pendingWhatsAppSend = false;
    private static volatile long pendingDeadlineMs = 0L;
    private static volatile String pendingMessageText = "";
    private static volatile String pendingContactName = "";
    private static volatile long lastClickMs = 0L;
    private static volatile long lastTextInjectMs = 0L;
    private static volatile long lastSendClickMs = 0L;

    private static volatile boolean pendingInstagramSend = false;
    private static volatile String pendingIgRecipient = "";
    private static volatile String pendingIgMessage = "";
    private static volatile long pendingIgDeadlineMs = 0L;
    private static volatile int igStage = 0;
    private static volatile long lastIgActionMs = 0L;

    private static volatile boolean pendingInstagramSearch = false;
    private static volatile String pendingIgSearchQuery = "";
    private static volatile long pendingIgSearchDeadlineMs = 0L;
    private static volatile int igSearchStage = 0;
    private static volatile long lastIgSearchActionMs = 0L;

    private static volatile boolean pendingSpotifyAutoPlay = false;
    private static volatile String pendingSpotifyQuery = "";
    private static volatile long pendingSpotifyDeadlineMs = 0L;
    private static volatile long lastSpotifyActionMs = 0L;

    private static volatile boolean pendingYouTubeAutoPlay = false;
    private static volatile boolean pendingYouTubeComment = false;
    private static volatile String pendingYouTubeCommentText = "";
    private static volatile String pendingCommentTargetApp = "";
    private static volatile long pendingYouTubeCommentDeadlineMs = 0L;
    private static volatile String pendingYouTubeQuery = "";
    private static volatile long pendingYouTubeDeadlineMs = 0L;
    private static volatile long lastYouTubeActionMs = 0L;

    private static volatile boolean pendingPhoneUnlock = false;
    private static volatile String pendingUnlockPin = "";
    private static volatile long pendingUnlockDeadlineMs = 0L;
    private static volatile long lastUnlockActionMs = 0L;
    private static volatile boolean unlockDigitsTyped = false;
    private static volatile Runnable pendingPostUnlockTask = null;
    private static volatile boolean hasPickedWhatsAppShare = false;

    private final Handler handler = new Handler(Looper.getMainLooper());

    private static volatile boolean whatsappSendDispatched = false;
    private static volatile int waTextInjectCount = 0;
    private static volatile boolean waSendVerificationPending = false;
    private static volatile boolean pendingRelockAfterWhatsAppSend = false;
    private static volatile boolean hasSeenWhatsAppDuringSecureDispatch = false;
    private static volatile boolean hasSeenWhatsAppComposer = false;
    private static volatile long secureDispatchArmedAtMs = 0L;
    private static volatile long lastProgrammaticActionAtMs = 0L;
    private static volatile int spotifyStage = 0;
    private static final Runnable hardSecurityRelockRunnable = JarvisAccessibilityService::forceAbortAndRelockPhone;
    private static final Runnable whatsappRetryPollRunnable = new Runnable() {
        @Override
        public void run() {
            JarvisAccessibilityService svc = instance;
            if (svc == null || !pendingWhatsAppSend || whatsappSendDispatched) return;
            long now = System.currentTimeMillis();
            if (now > pendingDeadlineMs) {
                pendingWhatsAppSend = false;
                return;
            }
            String activePkg = "com.whatsapp";
            try {
                AccessibilityNodeInfo r = svc.getRootInActiveWindow();
                if (r != null && r.getPackageName() != null) {
                    String rp = r.getPackageName().toString();
                    if ("com.whatsapp".equals(rp) || "com.whatsapp.w4b".equals(rp)) {
                        activePkg = rp;
                    }
                }
            } catch (Exception ignored) {
            }
            if ("com.whatsapp".equals(activePkg) || "com.whatsapp.w4b".equals(activePkg)) {
                svc.tryClickWhatsAppSend(activePkg);
            }
            if (pendingWhatsAppSend && !whatsappSendDispatched && System.currentTimeMillis() <= pendingDeadlineMs) {
                svc.handler.postDelayed(this, 220L);
            }
        }
    };

    public interface ScreenSnapshotCallback {
        void onSnapshot(String base64DataUrl, String error);
    }

    public static void captureScreenBitmapBase64(ScreenSnapshotCallback cb) {
        if (cb == null) return;
        JarvisAccessibilityService svc = instance;
        if (svc == null) {
            cb.onSnapshot("", "needs_accessibility");
            return;
        }
        if (Build.VERSION.SDK_INT < 30) {
            cb.onSnapshot("", "needs_media_projection");
            return;
        }
        try {
            svc.takeScreenshot(
                Display.DEFAULT_DISPLAY,
                svc.getMainExecutor(),
                new AccessibilityService.TakeScreenshotCallback() {
                    @Override
                    public void onSuccess(AccessibilityService.ScreenshotResult screenshot) {
                        Bitmap hwBmp = null;
                        Bitmap swBmp = null;
                        Bitmap scaled = null;
                        try {
                            HardwareBuffer buf = screenshot.getHardwareBuffer();
                            ColorSpace cs = screenshot.getColorSpace();
                            hwBmp = Bitmap.wrapHardwareBuffer(buf, cs);
                            if (buf != null) buf.close();
                            if (hwBmp == null) {
                                cb.onSnapshot("", "capture_empty");
                                return;
                            }
                            swBmp = hwBmp.copy(Bitmap.Config.ARGB_8888, false);
                            int w = swBmp.getWidth();
                            int h = swBmp.getHeight();
                            int maxDim = 1080;
                            Bitmap target = swBmp;
                            if (Math.max(w, h) > maxDim) {
                                float scale = (float) maxDim / Math.max(w, h);
                                scaled = Bitmap.createScaledBitmap(swBmp, Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)), true);
                                target = scaled;
                            }
                            ByteArrayOutputStream baos = new ByteArrayOutputStream();
                            target.compress(Bitmap.CompressFormat.JPEG, 82, baos);
                            String b64 = Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP);
                            cb.onSnapshot("data:image/jpeg;base64," + b64, "");
                        } catch (Throwable err) {
                            cb.onSnapshot("", "capture_error:" + err.getMessage());
                        } finally {
                            if (scaled != null && scaled != swBmp) scaled.recycle();
                            if (swBmp != null) swBmp.recycle();
                            if (hwBmp != null) hwBmp.recycle();
                        }
                    }

                    @Override
                    public void onFailure(int errorCode) {
                        cb.onSnapshot("", "screenshot_failed_" + errorCode);
                    }
                }
            );
        } catch (Throwable err) {
            cb.onSnapshot("", "needs_media_projection");
        }
    }

    private static volatile boolean pendingAnswerCall = false;
    private static volatile boolean pendingEndCall = false;
    private static volatile boolean pendingEnsureSpeaker = false;
    private static volatile long pendingCallDeadlineMs = 0L;
    private static volatile long lastCallActionMs = 0L;

    private static volatile boolean pendingAutoDownloadTap = false;
    private static volatile String pendingDownloadQuery = "";
    private static volatile long pendingDownloadDeadlineMs = 0L;
    private static volatile long lastDownloadTapMs = 0L;
    private static volatile int downloadTapsCount = 0;
    private static volatile int playStoreCardClicks = 0;

    private static volatile boolean pendingCameraCapture = false;
    private static volatile boolean pendingWantFrontCamera = false;
    private static volatile boolean cameraFlippedFront = false;
    private static volatile long pendingCameraDeadlineMs = 0L;
    private static volatile long lastCameraActionMs = 0L;

    public static void armHardSecurityRelockTimeout(long delayMs) {
        JarvisAccessibilityService svc = instance;
        if (svc == null) return;
        svc.handler.removeCallbacks(hardSecurityRelockRunnable);
        svc.handler.postDelayed(hardSecurityRelockRunnable, Math.max(4000L, Math.min(45000L, delayMs)));
    }

    public static void forceAbortAndRelockPhone() {
        JarvisAccessibilityService svc = instance;
        boolean needRelock = pendingRelockAfterWhatsAppSend || JarvisFloatingOrb.isSecureTouchShieldActive();
        pendingWhatsAppSend = false;
        whatsappSendDispatched = true;
        waTextInjectCount = 0;
        waSendVerificationPending = false;
        pendingRelockAfterWhatsAppSend = false;
        hasSeenWhatsAppDuringSecureDispatch = false;
        hasSeenWhatsAppComposer = false;
        pendingMessageText = "";
        pendingContactName = "";
        hasPickedWhatsAppShare = false;
        pendingPhoneUnlock = false;
        pendingUnlockPin = "";
        pendingPostUnlockTask = null;
        JarvisFloatingOrb.hideSecureTouchShield();
        JarvisFloatingOrb.hideNow();
        if (svc != null) {
            svc.handler.removeCallbacks(whatsappRetryPollRunnable);
            svc.handler.removeCallbacks(hardSecurityRelockRunnable);
            if (needRelock) {
                try {
                    svc.performGlobalAction(GLOBAL_ACTION_HOME);
                } catch (Exception ignored) {
                }
                svc.handler.postDelayed(JarvisAccessibilityService::lockPhoneScreenNow, 220L);
                lockPhoneScreenNow();
            }
        }
    }

    public static void cancelPendingActions() {
        boolean wasSecurePending = pendingRelockAfterWhatsAppSend;
        pendingWhatsAppSend = false;
        whatsappSendDispatched = true;
        waTextInjectCount = 0;
        waSendVerificationPending = false;
        pendingRelockAfterWhatsAppSend = false;
        hasSeenWhatsAppDuringSecureDispatch = false;
        hasSeenWhatsAppComposer = false;
        pendingMessageText = "";
        pendingContactName = "";
        hasPickedWhatsAppShare = false;
        pendingInstagramSend = false;
        pendingIgRecipient = "";
        pendingIgMessage = "";
        pendingInstagramSearch = false;
        pendingIgSearchQuery = "";
        igSearchStage = 0;
        pendingSpotifyAutoPlay = false;
        pendingSpotifyQuery = "";
        spotifyStage = 0;
        pendingYouTubeAutoPlay = false;
        pendingYouTubeQuery = "";
        pendingPhoneUnlock = false;
        pendingUnlockPin = "";
        pendingPostUnlockTask = null;
        pendingAnswerCall = false;
        pendingEndCall = false;
        pendingAutoDownloadTap = false;
        pendingCameraCapture = false;
        pendingDownloadQuery = "";
        downloadTapsCount = 0;
        JarvisFloatingOrb.hideSecureTouchShield();
        JarvisAccessibilityService svc = instance;
        if (svc != null) {
            svc.handler.removeCallbacks(whatsappRetryPollRunnable);
            svc.handler.removeCallbacks(hardSecurityRelockRunnable);
            if (wasSecurePending) {
                svc.handler.postDelayed(JarvisAccessibilityService::lockPhoneScreenNow, 150L);
            }
        }
    }

    public static boolean launchActivityFromService(Intent intent) {
        JarvisAccessibilityService svc = instance;
        if (svc == null || intent == null) return false;
        try {
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            svc.startActivity(intent);
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    public static void armWhatsAppAutoSend(String message) {
        armWhatsAppAutoSend(message, "", 28000L, false);
    }

    public static void armWhatsAppAutoSend(String message, String contactName) {
        armWhatsAppAutoSend(message, contactName, 28000L, false);
    }

    public static void armWhatsAppAutoSend(String message, String contactName, long timeoutMs) {
        armWhatsAppAutoSend(message, contactName, timeoutMs, false);
    }

    public static void armWhatsAppAutoSend(String message, String contactName, long timeoutMs, boolean autoRelockAfterSend) {
        pendingMessageText = message != null ? message.trim() : "";
        pendingContactName = contactName != null ? contactName.trim() : "";
        pendingDeadlineMs = System.currentTimeMillis() + Math.max(18000L, timeoutMs);
        hasPickedWhatsAppShare = false;
        whatsappSendDispatched = false;
        waTextInjectCount = 0;
        waSendVerificationPending = false;
        pendingRelockAfterWhatsAppSend = autoRelockAfterSend;
        hasSeenWhatsAppDuringSecureDispatch = false;
        hasSeenWhatsAppComposer = false;
        if (autoRelockAfterSend) {
            secureDispatchArmedAtMs = System.currentTimeMillis();
        }
        lastSendClickMs = 0L;
        lastTextInjectMs = 0L;
        lastClickMs = 0L;
        pendingWhatsAppSend = true;
        JarvisAccessibilityService svc = instance;
        if (svc != null) {
            svc.handler.removeCallbacks(whatsappRetryPollRunnable);
            svc.handler.postDelayed(whatsappRetryPollRunnable, 550L);
        }
    }

    public static void armInstagramAutoSend(String recipient, String message) {
        pendingInstagramSearch = false;
        pendingIgRecipient = recipient != null ? recipient.trim() : "";
        pendingIgMessage = message != null ? message.trim() : "";
        pendingIgDeadlineMs = System.currentTimeMillis() + 30000L;
        igStage = 0;
        pendingInstagramSend = !pendingIgRecipient.isEmpty();
    }

    public static void armInstagramSearch(String query) {
        pendingInstagramSend = false;
        pendingIgSearchQuery = query != null ? query.trim() : "";
        pendingIgSearchDeadlineMs = System.currentTimeMillis() + 24000L;
        igSearchStage = 0;
        lastIgSearchActionMs = 0L;
        pendingInstagramSearch = !pendingIgSearchQuery.isEmpty();
        JarvisAccessibilityService svc = instance;
        if (svc != null && pendingInstagramSearch) {
            svc.handler.postDelayed(svc::tryAutomateInstagramSearch, 850L);
            svc.handler.postDelayed(svc::tryAutomateInstagramSearch, 1650L);
            svc.handler.postDelayed(svc::tryAutomateInstagramSearch, 2550L);
            svc.handler.postDelayed(svc::tryAutomateInstagramSearch, 3600L);
        }
    }

    public static void armSpotifyAutoPlay(String query) {
        pendingSpotifyQuery = query != null ? query.trim() : "";
        pendingSpotifyDeadlineMs = System.currentTimeMillis() + 20000L;
        spotifyStage = 0;
        lastSpotifyActionMs = 0L;
        pendingSpotifyAutoPlay = true;
        JarvisAccessibilityService svc = instance;
        if (svc != null) {
            svc.handler.postDelayed(svc::tryAutoPlaySpotify, 900L);
            svc.handler.postDelayed(svc::tryAutoPlaySpotify, 1850L);
            svc.handler.postDelayed(svc::tryAutoPlaySpotify, 2900L);
            svc.handler.postDelayed(svc::tryAutoPlaySpotify, 4100L);
            svc.handler.postDelayed(svc::tryAutoPlaySpotify, 5400L);
        }
    }

    public static void armYouTubeAutoPlay(String query) {
        pendingYouTubeQuery = query != null ? query.trim() : "";
        pendingYouTubeDeadlineMs = System.currentTimeMillis() + 22000L;
        lastYouTubeActionMs = 0L;
        pendingYouTubeAutoPlay = true;
        JarvisAccessibilityService svc = instance;
        if (svc != null) {
            svc.handler.postDelayed(svc::tryAutoPlayYouTube, 1100L);
            svc.handler.postDelayed(svc::tryAutoPlayYouTube, 1950L);
            svc.handler.postDelayed(svc::tryAutoPlayYouTube, 2950L);
            svc.handler.postDelayed(svc::tryAutoPlayYouTube, 4100L);
            svc.handler.postDelayed(svc::tryAutoPlayYouTube, 5500L);
        }
    }

    public static void armYouTubeComment(String commentText) {
        armCommentForApp(commentText, "youtube");
    }

    public static void armCommentForApp(String commentText, String targetApp) {
        String clean = commentText != null ? commentText.trim() : "";
        if (clean.isEmpty()) return;
        pendingYouTubeCommentText = clean;
        pendingCommentTargetApp = targetApp != null ? targetApp.trim().toLowerCase(Locale.ROOT) : "";
        pendingYouTubeCommentDeadlineMs = System.currentTimeMillis() + 25000L;
        pendingYouTubeComment = true;
        JarvisAccessibilityService svc = instance;
        if (svc != null) {
            svc.handler.postDelayed(svc::tryPostYouTubeComment, 700L);
            svc.handler.postDelayed(svc::tryPostYouTubeComment, 1800L);
            svc.handler.postDelayed(svc::tryPostYouTubeComment, 3200L);
        }
    }

    private void tryPostYouTubeComment() {
        if (!pendingYouTubeComment) return;
        if (System.currentTimeMillis() > pendingYouTubeCommentDeadlineMs) {
            pendingYouTubeComment = false;
            pendingCommentTargetApp = "";
            return;
        }
        try {
            AccessibilityNodeInfo root = getRootInActiveWindow();
            if (root == null) return;
            CharSequence rootPkgCs = root.getPackageName();
            if (rootPkgCs == null) return;
            String rootPkg = rootPkgCs.toString();

            boolean isYt = "com.google.android.youtube".equals(rootPkg);
            boolean isIg = "com.instagram.android".equals(rootPkg);
            boolean isWa = "com.whatsapp".equals(rootPkg) || "com.whatsapp.w4b".equals(rootPkg);
            if (!isYt && !isIg && !isWa) return;
            if (!pendingCommentTargetApp.isEmpty()) {
                if ("youtube".equals(pendingCommentTargetApp) && !isYt) return;
                if ("instagram".equals(pendingCommentTargetApp) && !isIg) return;
                if ("whatsapp".equals(pendingCommentTargetApp) && !isWa) return;
            }

            // Step 1: If comment / reply EditText is visible, paste text & tap Send/Post
            AccessibilityNodeInfo editBox = findFirstEditableNode(root);
            if (editBox != null) {
                Bundle args = new Bundle();
                args.putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, pendingYouTubeCommentText);
                editBox.performAction(AccessibilityNodeInfo.ACTION_FOCUS);
                editBox.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args);
                lastProgrammaticActionAtMs = System.currentTimeMillis();
                final String activeAppPkg = rootPkg;
                handler.postDelayed(() -> {
                    try {
                        AccessibilityNodeInfo r2 = getRootInActiveWindow();
                        if (r2 == null) return;
                        String[] sendHints = new String[]{ "send comment", "post comment", "send", "post", "भेजें", "पाठवा" };
                        AccessibilityNodeInfo bestBtn = null;
                        for (String hint : sendHints) {
                            List<AccessibilityNodeInfo> byText = r2.findAccessibilityNodeInfosByText(hint);
                            if (byText != null && !byText.isEmpty()) {
                                for (AccessibilityNodeInfo sn : byText) {
                                    bestBtn = climbClickable(sn, 3);
                                    if (bestBtn != null) break;
                                }
                            }
                            if (bestBtn == null) {
                                List<AccessibilityNodeInfo> byDesc = findNodesByDescContains(r2, hint);
                                for (AccessibilityNodeInfo sn : byDesc) {
                                    bestBtn = climbClickable(sn, 3);
                                    if (bestBtn != null) break;
                                }
                            }
                            if (bestBtn != null) break;
                        }
                        if (bestBtn == null && (activeAppPkg.startsWith("com.whatsapp"))) {
                            bestBtn = findWhatsAppSendButton(r2, activeAppPkg, findFirstEditableNode(r2));
                        }
                        if (bestBtn != null) {
                            if (!bestBtn.performAction(AccessibilityNodeInfo.ACTION_CLICK)) {
                                tapNodePhysically(bestBtn);
                            }
                            pendingYouTubeComment = false;
                            pendingCommentTargetApp = "";
                        }
                    } catch (Throwable ignored) {}
                }, 480L);
                return;
            }

            // Step 2: Open comment / status-reply composer row
            String[] triggers = isWa
                ? new String[]{ "Reply", "Type a reply", "Add a caption", "reply" }
                : (isIg
                    ? new String[]{ "Add a comment", "Send message", "Comment", "Reply" }
                    : new String[]{ "Add a comment", "Comments", "comment" });
            for (String t : triggers) {
                List<AccessibilityNodeInfo> nodes = root.findAccessibilityNodeInfosByText(t);
                if (nodes != null) {
                    for (AccessibilityNodeInfo n : nodes) {
                        AccessibilityNodeInfo target = climbClickable(n, 3);
                        if (target != null) {
                            if (!target.performAction(AccessibilityNodeInfo.ACTION_CLICK)) {
                                tapNodePhysically(target);
                            }
                            lastProgrammaticActionAtMs = System.currentTimeMillis();
                            handler.postDelayed(this::tryPostYouTubeComment, 700L);
                            return;
                        }
                    }
                }
            }
        } catch (Throwable ignored) {}
    }

    private AccessibilityNodeInfo climbClickable(AccessibilityNodeInfo node, int maxDepth) {
        AccessibilityNodeInfo target = node;
        for (int depth = 0; target != null && depth < maxDepth; depth++) {
            if (target.isClickable() && target.isEnabled()) {
                return target;
            }
            target = target.getParent();
        }
        return null;
    }

    private AccessibilityNodeInfo findFirstEditableNode(AccessibilityNodeInfo node) {
        if (node == null) return null;
        if (node.isEditable() || "android.widget.EditText".equals(String.valueOf(node.getClassName()))) return node;
        for (int i = 0; i < node.getChildCount(); i++) {
            AccessibilityNodeInfo found = findFirstEditableNode(node.getChild(i));
            if (found != null) return found;
        }
        return null;
    }

    private List<AccessibilityNodeInfo> findNodesByDescContains(AccessibilityNodeInfo node, String needle) {
        List<AccessibilityNodeInfo> res = new java.util.ArrayList<>();
        if (node == null || needle == null) return res;
        CharSequence desc = node.getContentDescription();
        if (desc != null && desc.toString().toLowerCase(Locale.ROOT).contains(needle.toLowerCase(Locale.ROOT))) {
            res.add(node);
        }
        for (int i = 0; i < node.getChildCount(); i++) {
            res.addAll(findNodesByDescContains(node.getChild(i), needle));
        }
        return res;
    }

    public static void armPhoneUnlock(String pin) {
        armPhoneUnlockAndRun(pin, null, 18000L);
    }

    public static void armPhoneUnlockAndRun(String pin, Runnable postUnlockTask) {
        armPhoneUnlockAndRun(pin, postUnlockTask, 18000L);
    }

    public static void armPhoneUnlockAndRun(String pin, Runnable postUnlockTask, long timeoutMs) {
        pendingUnlockPin = pin != null ? pin.trim() : "";
        pendingPostUnlockTask = postUnlockTask;
        pendingUnlockDeadlineMs = System.currentTimeMillis() + Math.max(12000L, timeoutMs);
        unlockDigitsTyped = false;
        lastUnlockActionMs = 0L;
        pendingPhoneUnlock = true;
        JarvisAccessibilityService svc = instance;
        if (svc != null) {
            svc.handler.postDelayed(svc::tryUnlockKeyguard, 120L);
        }
    }

    public static void triggerImmediateUnlock() {
        JarvisAccessibilityService svc = instance;
        if (svc != null && pendingPhoneUnlock) {
            svc.handler.post(svc::tryUnlockKeyguard);
        }
    }

    public static void armAnswerIncomingCall() {
        pendingEndCall = false;
        pendingAnswerCall = true;
        pendingCallDeadlineMs = System.currentTimeMillis() + 12000L;
        lastCallActionMs = 0L;
        JarvisAccessibilityService svc = instance;
        if (svc != null) {
            svc.handler.postDelayed(svc::tryHandleCallScreenButton, 180L);
            svc.handler.postDelayed(svc::tryHandleCallScreenButton, 550L);
            svc.handler.postDelayed(svc::tryHandleCallScreenButton, 1050L);
        }
    }

    public static void armEnsureSpeakerDuringCall() {
        if (pendingEndCall) return;
        pendingEnsureSpeaker = true;
        pendingCallDeadlineMs = Math.max(pendingCallDeadlineMs, System.currentTimeMillis() + 6500L);
        JarvisAccessibilityService svc = instance;
        if (svc != null) {
            svc.handler.postDelayed(svc::tryHandleCallScreenButton, 180L);
            svc.handler.postDelayed(svc::tryHandleCallScreenButton, 550L);
            svc.handler.postDelayed(svc::tryHandleCallScreenButton, 1050L);
        }
    }

    public static void armEndPhoneCall() {
        pendingAnswerCall = false;
        pendingEnsureSpeaker = false;
        pendingEndCall = true;
        pendingCallDeadlineMs = System.currentTimeMillis() + 10000L;
        lastCallActionMs = 0L;
        JarvisAccessibilityService svc = instance;
        if (svc != null) {
            svc.handler.postDelayed(svc::tryHandleCallScreenButton, 120L);
            svc.handler.postDelayed(svc::tryHandleCallScreenButton, 520L);
            svc.handler.postDelayed(svc::tryHandleCallScreenButton, 1050L);
        }
    }

    public static void armAutoDownloadTap(String query, long durationMs) {
        pendingDownloadQuery = query != null ? query.trim() : "";
        pendingDownloadDeadlineMs = System.currentTimeMillis() + Math.max(4000L, durationMs);
        lastDownloadTapMs = 0L;
        downloadTapsCount = 0;
        playStoreCardClicks = 0;
        pendingAutoDownloadTap = true;
        JarvisAccessibilityService svc = instance;
        if (svc != null) {
            svc.handler.postDelayed(svc::tryAutoTapDownloadOrInstall, 1200L);
            svc.handler.postDelayed(svc::tryAutoTapDownloadOrInstall, 2600L);
            svc.handler.postDelayed(svc::tryAutoTapDownloadOrInstall, 4200L);
            svc.handler.postDelayed(svc::tryAutoTapDownloadOrInstall, 6200L);
        }
    }

    public static void armCameraSelfieCapture(boolean wantFront, long durationMs) {
        pendingWantFrontCamera = wantFront;
        cameraFlippedFront = !wantFront;
        pendingCameraDeadlineMs = System.currentTimeMillis() + Math.max(5000L, durationMs);
        lastCameraActionMs = 0L;
        pendingCameraCapture = true;
        JarvisAccessibilityService svc = instance;
        if (svc != null) {
            svc.handler.postDelayed(svc::tryCameraSelfieCapture, 1150L);
            svc.handler.postDelayed(svc::tryCameraSelfieCapture, 2400L);
            svc.handler.postDelayed(svc::tryCameraSelfieCapture, 3800L);
        }
    }

    public static String captureVisibleScreenText() {
        JarvisAccessibilityService svc = instance;
        if (svc != null) {
            try {
                AccessibilityNodeInfo root = svc.getRootInActiveWindow();
                if (root != null && root.getPackageName() != null) {
                    String pkg = root.getPackageName().toString();
                    if (!svc.getPackageName().equals(pkg) && !"com.android.systemui".equals(pkg)) {
                        StringBuilder sb = new StringBuilder();
                        LinkedHashSet<String> seen = new LinkedHashSet<>();
                        svc.collectVisibleText(root, sb, seen);
                        String live = sb.toString().trim();
                        if (!live.isEmpty()) {
                            lastNonJarvisScreenText = live;
                            lastNonJarvisPkg = pkg;
                            lastNonJarvisAtMs = System.currentTimeMillis();
                            return live;
                        }
                    }
                }
            } catch (Exception ignored) {
            }
        }
        if (lastNonJarvisScreenText != null && !lastNonJarvisScreenText.isEmpty()
            && (System.currentTimeMillis() - lastNonJarvisAtMs) < 90000L) {
            return lastNonJarvisScreenText;
        }
        return "";
    }

    private void collectVisibleText(AccessibilityNodeInfo node, StringBuilder sb, LinkedHashSet<String> seen) {
        if (node == null || sb.length() >= 1800) return;
        if (node.isVisibleToUser()) {
            CharSequence t = node.getText();
            CharSequence d = node.getContentDescription();
            if (t != null) {
                String ts = t.toString().replaceAll("\\\\s+", " ").trim();
                if (ts.length() >= 2 && seen.add(ts)) {
                    if (sb.length() > 0) sb.append(" | ");
                    sb.append(ts);
                }
            }
            if (d != null && sb.length() < 1800) {
                String ds = d.toString().replaceAll("\\\\s+", " ").trim();
                if (ds.length() >= 3 && seen.add(ds)) {
                    if (sb.length() > 0) sb.append(" | ");
                    sb.append(ds);
                }
            }
        }
        for (int i = 0; i < node.getChildCount() && sb.length() < 1800; i++) {
            collectVisibleText(node.getChild(i), sb, seen);
        }
    }

    public static String performGlobalUiAction(String action, String target, String inputText) {
        JarvisAccessibilityService svc = instance;
        if (svc == null) return "needs_accessibility";
        return svc.executeUiActionInternal(action, target, inputText);
    }

    public static String lockPhoneScreenNow() {
        JarvisAccessibilityService svc = instance;
        if (svc == null) return "needs_accessibility";
        if (Build.VERSION.SDK_INT >= 28) {
            return svc.performGlobalAction(GLOBAL_ACTION_LOCK_SCREEN) ? "ok:locked" : "failed";
        }
        return "unsupported";
    }

    public static boolean isEnabled(Context ctx) {
        if (isServiceConnected || instance != null) return true;
        if (ctx == null) return false;
        try {
            AccessibilityManager am = (AccessibilityManager) ctx.getSystemService(Context.ACCESSIBILITY_SERVICE);
            if (am != null) {
                List<AccessibilityServiceInfo> list = am.getEnabledAccessibilityServiceList(AccessibilityServiceInfo.FEEDBACK_ALL_MASK);
                if (list != null) {
                    String myPkg = ctx.getPackageName();
                    for (AccessibilityServiceInfo info : list) {
                        if (info != null && info.getId() != null && info.getId().contains(myPkg)) {
                            return true;
                        }
                    }
                }
            }
        } catch (Exception ignored) {
        }
        try {
            String enabledServices = Settings.Secure.getString(
                ctx.getContentResolver(),
                Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
            );
            return enabledServices != null && enabledServices.contains(ctx.getPackageName() + "/");
        } catch (Exception ignored) {
            return false;
        }
    }

    @Override
    protected void onServiceConnected() {
        super.onServiceConnected();
        isServiceConnected = true;
        instance = this;
    }

    @Override
    public void onInterrupt() {}

    @Override
    public void onDestroy() {
        isServiceConnected = false;
        instance = null;
        super.onDestroy();
    }

    @Override
    public void onAccessibilityEvent(AccessibilityEvent event) {
        if (event == null || event.getPackageName() == null) return;
        String pkg = event.getPackageName().toString();
        long now = System.currentTimeMillis();

        int evtType = event.getEventType();
        if (evtType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED || evtType == AccessibilityEvent.TYPE_WINDOWS_CHANGED) {
            String pkgLower = pkg.toLowerCase(Locale.ROOT);
            boolean isTransientOverlay = "com.android.systemui".equals(pkgLower)
                || "android".equals(pkgLower)
                || pkgLower.contains("inputmethod")
                || pkgLower.contains("keyboard")
                || pkgLower.contains("honeyboard")
                || pkgLower.contains("volume");
            if (!isTransientOverlay && !pkg.equals(currentForegroundPackage)) {
                currentForegroundPackage = pkg;
                JarvisBackgroundService.onForegroundPackageChanged(pkg);
            }
            if (evtType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED
                    && !isTransientOverlay && !getPackageName().equals(pkgLower) && (now - lastNonJarvisAtMs) > 5000L) {
                try {
                    AccessibilityNodeInfo r = getRootInActiveWindow();
                    if (r != null) {
                        StringBuilder sb = new StringBuilder();
                        collectVisibleText(r, sb, new LinkedHashSet<>());
                        String snap = sb.toString().trim();
                        if (!snap.isEmpty()) {
                            lastNonJarvisScreenText = snap;
                            lastNonJarvisPkg = pkg;
                            lastNonJarvisAtMs = now;
                        }
                    }
                } catch (Exception ignored) {
                }
            }
            if (pendingRelockAfterWhatsAppSend && !pendingPhoneUnlock && !whatsappSendDispatched) {
                if ("com.whatsapp".equals(pkgLower) || "com.whatsapp.w4b".equals(pkgLower)) {
                    hasSeenWhatsAppDuringSecureDispatch = true;
                }
                boolean isAllowedDuringWaLockFlow = "com.whatsapp".equals(pkgLower)
                    || "com.whatsapp.w4b".equals(pkgLower)
                    || "com.android.systemui".equals(pkgLower)
                    || "android".equals(pkgLower)
                    || getPackageName().toLowerCase(Locale.ROOT).equals(pkgLower)
                    || pkgLower.contains("inputmethod")
                    || pkgLower.contains("keyboard")
                    || pkgLower.contains("honeyboard")
                    || pkgLower.contains("launcher")
                    || pkgLower.contains("biometrics")
                    || pkgLower.contains("permissioncontroller")
                    || pkgLower.contains("google.android.gms")
                    || pkgLower.contains("samsung.android.app")
                    || pkgLower.contains("dialer")
                    || pkgLower.contains("incallui");
                // Only abort if WhatsApp had ALREADY opened and user manually left it (stops false Shield-Point aborts!)
                if (hasSeenWhatsAppDuringSecureDispatch
                        && !isAllowedDuringWaLockFlow
                        && !waSendVerificationPending
                        && evtType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED
                        && (now - secureDispatchArmedAtMs) >= 1800L) {
                    forceAbortAndRelockPhone();
                    return;
                }
            }
        }
        if (evtType == AccessibilityEvent.TYPE_VIEW_CLICKED
                && pendingRelockAfterWhatsAppSend && !pendingPhoneUnlock && !whatsappSendDispatched && !waSendVerificationPending) {
            if (hasSeenWhatsAppDuringSecureDispatch
                    && (now - secureDispatchArmedAtMs) >= 1800L
                    && (now - lastProgrammaticActionAtMs) > 1200L
                    && !JarvisFloatingOrb.isProgrammaticTapActive()) {
                forceAbortAndRelockPhone();
                return;
            }
        }

        if (pendingCameraCapture && pkg.toLowerCase(Locale.ROOT).contains("camera")) {
            if (now > pendingCameraDeadlineMs) {
                pendingCameraCapture = false;
            } else {
                tryCameraSelfieCapture();
            }
        }

        if (pendingPhoneUnlock && (pkg.contains("systemui") || pkg.contains("keyguard") || pkg.contains("lockscreen"))) {
            if (now > pendingUnlockDeadlineMs) {
                pendingPhoneUnlock = false;
                pendingUnlockPin = "";
                return;
            }
            tryUnlockKeyguard();
            return;
        }

        if (pendingYouTubeAutoPlay && "com.google.android.youtube".equals(pkg)) {
            if (now > pendingYouTubeDeadlineMs) {
                pendingYouTubeAutoPlay = false;
                return;
            }
            tryAutoPlayYouTube();
            return;
        }

        if (pendingSpotifyAutoPlay
                && ("com.spotify.music".equals(pkg)
                    || "com.google.android.apps.youtube.music".equals(pkg)
                    || "com.google.android.youtube".equals(pkg))) {
            if (now > pendingSpotifyDeadlineMs) {
                pendingSpotifyAutoPlay = false;
                return;
            }
            tryAutoPlaySpotify();
            return;
        }

        if (pendingWhatsAppSend && !whatsappSendDispatched && ("com.whatsapp".equals(pkg) || "com.whatsapp.w4b".equals(pkg))) {
            if (now > pendingDeadlineMs) {
                pendingWhatsAppSend = false;
                return;
            }
            tryClickWhatsAppSend(pkg);
            return;
        }

        if (pendingInstagramSend && "com.instagram.android".equals(pkg)) {
            if (now > pendingIgDeadlineMs) {
                pendingInstagramSend = false;
                return;
            }
            tryAutomateInstagramDm();
            handler.postDelayed(() -> {
                if (pendingInstagramSend && System.currentTimeMillis() <= pendingIgDeadlineMs) {
                    tryAutomateInstagramDm();
                }
            }, 650L);
            return;
        }

        if (pendingInstagramSearch && "com.instagram.android".equals(pkg)) {
            if (now > pendingIgSearchDeadlineMs) {
                pendingInstagramSearch = false;
                return;
            }
            tryAutomateInstagramSearch();
            handler.postDelayed(() -> {
                if (pendingInstagramSearch && System.currentTimeMillis() <= pendingIgSearchDeadlineMs) {
                    tryAutomateInstagramSearch();
                }
            }, 650L);
            return;
        }

        if (pendingAnswerCall || pendingEndCall || pendingEnsureSpeaker) {
            if (now > pendingCallDeadlineMs) {
                pendingAnswerCall = false;
                pendingEndCall = false;
                pendingEnsureSpeaker = false;
                return;
            }
            String pkgLow = pkg.toLowerCase(Locale.ROOT);
            if (pkgLow.contains("dialer") || pkgLow.contains("incallui") || pkgLow.contains("telecom") || pkgLow.contains("phone") || pkgLow.contains("systemui")) {
                tryHandleCallScreenButton();
            }
        }

        if (pendingAutoDownloadTap) {
            if (now > pendingDownloadDeadlineMs || downloadTapsCount >= 2) {
                pendingAutoDownloadTap = false;
                return;
            }
            String pkgLow = pkg.toLowerCase(Locale.ROOT);
            if (pkgLow.equals("com.android.vending")
                || pkgLow.contains("chrome")
                || pkgLow.contains("browser")
                || pkgLow.contains("sbrowser")
                || pkgLow.contains("firefox")
                || pkgLow.contains("opera")
                || pkgLow.contains("edge")
                || pkgLow.contains("brave")
                || pkgLow.contains("webview")) {
                tryAutoTapDownloadOrInstall();
            }
        }
    }

    private void tryHandleCallScreenButton() {
        if (!pendingAnswerCall && !pendingEndCall && !pendingEnsureSpeaker) return;
        long now = System.currentTimeMillis();
        if (now > pendingCallDeadlineMs) {
            pendingAnswerCall = false;
            pendingEndCall = false;
            pendingEnsureSpeaker = false;
            return;
        }
        if (now - lastCallActionMs < 360L) return;

        // Collect active root plus all interactive windows (essential for Samsung OneUI heads-up incoming call banner)
        java.util.List<AccessibilityNodeInfo> candidateRoots = new java.util.ArrayList<>();
        try {
            AccessibilityNodeInfo activeRoot = getRootInActiveWindow();
            if (activeRoot != null) candidateRoots.add(activeRoot);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                java.util.List<android.view.accessibility.AccessibilityWindowInfo> wins = getWindows();
                if (wins != null) {
                    for (android.view.accessibility.AccessibilityWindowInfo w : wins) {
                        if (w != null) {
                            AccessibilityNodeInfo wr = w.getRoot();
                            if (wr != null && !candidateRoots.contains(wr)) {
                                candidateRoots.add(wr);
                            }
                        }
                    }
                }
            }
        } catch (Exception ignored) {
        }
        if (candidateRoots.isEmpty()) return;

        try {
            if (pendingAnswerCall) {
                String[] knownAnswerIds = new String[]{
                    "com.samsung.android.incallui:id/incoming_call_answer_button",
                    "com.samsung.android.incallui:id/incoming_call_accept_button",
                    "com.samsung.android.incallui:id/answer_call_button",
                    "com.samsung.android.incallui:id/answer_button",
                    "com.samsung.android.incallui:id/receive_button",
                    "com.android.server.telecom:id/answer_button",
                    "com.google.android.dialer:id/incall_answer_button",
                    "com.google.android.dialer:id/answer_button",
                    "com.android.incallui:id/answer_button"
                };
                for (AccessibilityNodeInfo r : candidateRoots) {
                    for (String vid : knownAnswerIds) {
                        AccessibilityNodeInfo btn = findClickableById(r, vid);
                        if (btn != null) {
                            lastCallActionMs = now;
                            pendingAnswerCall = false;
                            if (!btn.performAction(AccessibilityNodeInfo.ACTION_CLICK)) {
                                tapNodePhysically(btn);
                            }
                            return;
                        }
                    }
                }
                String[] keywords = new String[]{ "answer", "accept", "pick up", "receive", "उठा", "रिसीव", "जवाब" };
                for (AccessibilityNodeInfo r : candidateRoots) {
                    for (String kw : keywords) {
                        AccessibilityNodeInfo btn = findClickableByTextOrDescContains(r, kw);
                        if (btn != null) {
                            lastCallActionMs = now;
                            pendingAnswerCall = false;
                            if (!btn.performAction(AccessibilityNodeInfo.ACTION_CLICK)) {
                                tapNodePhysically(btn);
                            }
                            return;
                        }
                    }
                }
                for (AccessibilityNodeInfo r : candidateRoots) {
                    String pkgLow = r.getPackageName() != null ? r.getPackageName().toString().toLowerCase(Locale.ROOT) : "";
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N && (pkgLow.contains("incallui") || pkgLow.contains("dialer"))) {
                        lastCallActionMs = now;
                        DisplayMetrics dm = getResources().getDisplayMetrics();
                        Path swipeAns = new Path();
                        swipeAns.moveTo(dm.widthPixels * 0.21f, dm.heightPixels * 0.81f);
                        swipeAns.lineTo(dm.widthPixels * 0.56f, dm.heightPixels * 0.62f);
                        dispatchGesture(new GestureDescription.Builder().addStroke(new GestureDescription.StrokeDescription(swipeAns, 0L, 220L)).build(), null, null);
                        return;
                    }
                }
            } else if (pendingEndCall) {
                String[] knownEndIds = new String[]{
                    "com.samsung.android.incallui:id/end_call_button",
                    "com.samsung.android.incallui:id/voice_disconnect_button",
                    "com.samsung.android.incallui:id/disconnect_button",
                    "com.samsung.android.incallui:id/end_button",
                    "com.samsung.android.incallui:id/call_end_button",
                    "com.samsung.android.incallui:id/incoming_call_reject_button",
                    "com.google.android.dialer:id/incall_end_call",
                    "com.android.incallui:id/endButton"
                };
                for (AccessibilityNodeInfo r : candidateRoots) {
                    for (String vid : knownEndIds) {
                        AccessibilityNodeInfo btn = findClickableById(r, vid);
                        if (btn != null) {
                            lastCallActionMs = now;
                            pendingEndCall = false;
                            if (!btn.performAction(AccessibilityNodeInfo.ACTION_CLICK)) {
                                tapNodePhysically(btn);
                            }
                            return;
                        }
                    }
                }
                String[] keywords = new String[]{ "end call", "hang up", "disconnect", "decline", "reject", "काट", "कट", "कॉल समाप्त" };
                for (AccessibilityNodeInfo r : candidateRoots) {
                    for (String kw : keywords) {
                        AccessibilityNodeInfo btn = findClickableByTextOrDescContains(r, kw);
                        if (btn != null) {
                            lastCallActionMs = now;
                            pendingEndCall = false;
                            if (!btn.performAction(AccessibilityNodeInfo.ACTION_CLICK)) {
                                tapNodePhysically(btn);
                            }
                            return;
                        }
                    }
                }
            } else if (pendingEnsureSpeaker) {
                AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
                if (am != null && am.isSpeakerphoneOn()) {
                    pendingEnsureSpeaker = false;
                    return;
                }
                String[] speakerIds = new String[]{
                    "com.samsung.android.incallui:id/speaker_button",
                    "com.samsung.android.incallui:id/voice_speaker_button",
                    "com.samsung.android.incallui:id/audio_route_button",
                    "com.samsung.android.incallui:id/toggle_speaker",
                    "com.samsung.android.incallui:id/speaker",
                    "com.google.android.dialer:id/incall_speaker",
                    "com.android.incallui:id/speakerButton"
                };
                for (AccessibilityNodeInfo r : candidateRoots) {
                    for (String vid : speakerIds) {
                        AccessibilityNodeInfo btn = findClickableById(r, vid);
                        if (btn != null) {
                            CharSequence descCs = btn.getContentDescription();
                            CharSequence txtCs = btn.getText();
                            String label = ((descCs != null ? descCs : "") + " " + (txtCs != null ? txtCs : "")).toLowerCase(Locale.ROOT);
                            boolean uiSaysSpeakerOn = btn.isChecked() || btn.isSelected() || label.contains("turn off") || label.contains("speaker on");
                            if (!uiSaysSpeakerOn || (am != null && !am.isSpeakerphoneOn() && !label.contains("turn off"))) {
                                lastCallActionMs = now;
                                if (!btn.performAction(AccessibilityNodeInfo.ACTION_CLICK)) {
                                    tapNodePhysically(btn);
                                }
                                if (am != null && am.isSpeakerphoneOn()) {
                                    pendingEnsureSpeaker = false;
                                }
                                return;
                            }
                            if (uiSaysSpeakerOn && (am == null || am.isSpeakerphoneOn())) {
                                pendingEnsureSpeaker = false;
                                return;
                            }
                        }
                    }
                    String pkgLow = r.getPackageName() != null ? r.getPackageName().toString().toLowerCase(Locale.ROOT) : "";
                    if (pkgLow.contains("incallui") || pkgLow.contains("dialer")) {
                        String[] spKeywords = new String[]{ "speaker", "स्पीकर" };
                        for (String spKw : spKeywords) {
                            AccessibilityNodeInfo btn = findClickableByTextOrDescContains(r, spKw);
                            if (btn != null) {
                                CharSequence descCs = btn.getContentDescription();
                                CharSequence txtCs = btn.getText();
                                String label = ((descCs != null ? descCs : "") + " " + (txtCs != null ? txtCs : "")).toLowerCase(Locale.ROOT);
                                if (!btn.isChecked() && !btn.isSelected() && !label.contains("turn off") && !label.contains("speaker on") && !label.contains("bluetooth") && !label.contains("earpiece")) {
                                    lastCallActionMs = now;
                                    if (!btn.performAction(AccessibilityNodeInfo.ACTION_CLICK)) {
                                        tapNodePhysically(btn);
                                    }
                                    if (am != null && am.isSpeakerphoneOn()) {
                                        pendingEnsureSpeaker = false;
                                    }
                                    return;
                                }
                            }
                        }
                    }
                }
            }
        } catch (Exception ignored) {
        }
    }

    private void tryAutomateInstagramSearch() {
        if (!pendingInstagramSearch || pendingIgSearchQuery.isEmpty()) return;
        long now = System.currentTimeMillis();
        if (now > pendingIgSearchDeadlineMs) {
            pendingInstagramSearch = false;
            return;
        }
        if (now - lastIgSearchActionMs < 620L) return;

        AccessibilityNodeInfo root = getRootInActiveWindow();
        if (root == null) return;

        try {
            // Step A: Editable search box visible -> focus, set query, submit IME search or pick first result
            AccessibilityNodeInfo searchField = findInstagramSearchBox(root);
            if (searchField != null) {
                String currentText = searchField.getText() != null ? searchField.getText().toString().trim() : "";
                if (!currentText.toLowerCase(Locale.ROOT).contains(pendingIgSearchQuery.toLowerCase(Locale.ROOT))) {
                    lastIgSearchActionMs = now;
                    igSearchStage = 1;
                    Bundle args = new Bundle();
                    args.putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, pendingIgSearchQuery);
                    searchField.performAction(AccessibilityNodeInfo.ACTION_CLICK);
                    searchField.performAction(AccessibilityNodeInfo.ACTION_FOCUS);
                    searchField.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args);
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                        handler.postDelayed(() -> {
                            try {
                                AccessibilityNodeInfo r = getRootInActiveWindow();
                                AccessibilityNodeInfo box = r != null ? findInstagramSearchBox(r) : null;
                                if (box != null) {
                                    box.performAction(AccessibilityNodeInfo.AccessibilityAction.ACTION_IME_ENTER.getId());
                                }
                            } catch (Exception ignored) {
                            }
                        }, 280L);
                    }
                    handler.postDelayed(this::tryAutomateInstagramSearch, 720L);
                    return;
                }

                AccessibilityNodeInfo seeAll = findClickableByTextOrDescContains(root, "see all results");
                if (seeAll != null) {
                    lastIgSearchActionMs = now;
                    pendingInstagramSearch = false;
                    if (!seeAll.performAction(AccessibilityNodeInfo.ACTION_CLICK)) {
                        tapNodePhysically(seeAll);
                    }
                    return;
                }

                AccessibilityNodeInfo matchRow = findMatchingRecipientRow(root, pendingIgSearchQuery);
                if (matchRow != null && igSearchStage >= 1) {
                    lastIgSearchActionMs = now;
                    pendingInstagramSearch = false;
                    if (!matchRow.performAction(AccessibilityNodeInfo.ACTION_CLICK)) {
                        tapNodePhysically(matchRow);
                    }
                    return;
                }

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && igSearchStage == 1) {
                    lastIgSearchActionMs = now;
                    igSearchStage = 2;
                    searchField.performAction(AccessibilityNodeInfo.AccessibilityAction.ACTION_IME_ENTER.getId());
                }
                return;
            }

            // Step B: On Explore tab -> tap top non-editable Search pill
            AccessibilityNodeInfo searchPill = findClickableById(root, "com.instagram.android:id/action_bar_search_edit_text");
            if (searchPill == null) {
                searchPill = findClickableByTextOrDescContains(root, "search");
            }
            if (searchPill != null) {
                lastIgSearchActionMs = now;
                if (!searchPill.performAction(AccessibilityNodeInfo.ACTION_CLICK)) {
                    tapNodePhysically(searchPill);
                }
                handler.postDelayed(this::tryAutomateInstagramSearch, 520L);
                return;
            }

            // Step C: On Home or other tab -> tap bottom Search/Explore tab
            AccessibilityNodeInfo searchTab = findClickableById(root, "com.instagram.android:id/search_tab");
            if (searchTab == null) searchTab = findClickableByTextOrDescContains(root, "search and explore");
            if (searchTab == null) searchTab = findClickableByTextOrDesc(root, "explore", "search");
            if (searchTab != null) {
                lastIgSearchActionMs = now;
                if (!searchTab.performAction(AccessibilityNodeInfo.ACTION_CLICK)) {
                    tapNodePhysically(searchTab);
                }
                handler.postDelayed(this::tryAutomateInstagramSearch, 580L);
            }
        } catch (Exception ignored) {
        }
    }

    private void tryAutomateInstagramDm() {
        if (!pendingInstagramSend) return;
        long now = System.currentTimeMillis();
        if (now - lastIgActionMs < 650L) return;

        AccessibilityNodeInfo root = getRootInActiveWindow();
        if (root == null) return;

        try {
            // Step A: Inside DM chat thread -> fill composer EditText and click Send
            AccessibilityNodeInfo composer = findInstagramComposer(root);
            if (composer != null && (igStage >= 1 || screenContainsText(root, pendingIgRecipient))) {
                String currentText = composer.getText() != null ? composer.getText().toString().trim() : "";
                if (pendingIgMessage.isEmpty()) {
                    pendingInstagramSend = false;
                    return;
                }
                if (currentText.isEmpty() || !currentText.equals(pendingIgMessage)) {
                    Bundle args = new Bundle();
                    args.putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, pendingIgMessage);
                    composer.performAction(AccessibilityNodeInfo.ACTION_FOCUS);
                    composer.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args);
                    lastIgActionMs = now;
                    return;
                }
                AccessibilityNodeInfo sendBtn = findClickableById(root, "com.instagram.android:id/row_thread_composer_button_send");
                if (sendBtn == null) sendBtn = findClickableByTextOrDesc(root, "send", "भेजें");
                if (sendBtn != null) {
                    lastIgActionMs = now;
                    pendingInstagramSend = false;
                    sendBtn.performAction(AccessibilityNodeInfo.ACTION_CLICK);
                }
                return;
            }

            // Step B: On DM inbox search -> type recipient name and tap matching user row
            AccessibilityNodeInfo searchField = findInstagramSearchBox(root);
            if (searchField != null) {
                String currentQuery = searchField.getText() != null ? searchField.getText().toString().trim() : "";
                if (!currentQuery.toLowerCase(Locale.ROOT).contains(pendingIgRecipient.toLowerCase(Locale.ROOT))) {
                    Bundle args = new Bundle();
                    args.putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, pendingIgRecipient);
                    searchField.performAction(AccessibilityNodeInfo.ACTION_CLICK);
                    searchField.performAction(AccessibilityNodeInfo.ACTION_FOCUS);
                    searchField.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args);
                    igStage = 1;
                    lastIgActionMs = now;
                    return;
                }
                AccessibilityNodeInfo matchRow = findMatchingRecipientRow(root, pendingIgRecipient);
                if (matchRow != null) {
                    lastIgActionMs = now;
                    igStage = 2;
                    matchRow.performAction(AccessibilityNodeInfo.ACTION_CLICK);
                }
                return;
            }

            // Step B2: Tap non-editable DM Search pill/bar if visible on DM inbox
            AccessibilityNodeInfo searchBarTrigger = findClickableByTextOrDescContains(root, "search");
            if (searchBarTrigger != null) {
                lastIgActionMs = now;
                searchBarTrigger.performAction(AccessibilityNodeInfo.ACTION_CLICK);
                return;
            }

            // Step C: On Instagram Home feed -> tap Direct / Messages inbox icon
            AccessibilityNodeInfo inboxBtn = findClickableById(root, "com.instagram.android:id/action_bar_inbox_button");
            if (inboxBtn == null) inboxBtn = findInstagramInboxButton(root);
            if (inboxBtn != null) {
                lastIgActionMs = now;
                inboxBtn.performAction(AccessibilityNodeInfo.ACTION_CLICK);
            }
        } catch (Exception ignored) {
        }
    }

    private AccessibilityNodeInfo findClickableByTextOrDescContains(AccessibilityNodeInfo node, String keyword) {
        if (node == null) return null;
        if (node.isVisibleToUser() && node.isEnabled() && node.isClickable() && !node.isEditable()) {
            String d = node.getContentDescription() != null ? node.getContentDescription().toString().toLowerCase(Locale.ROOT) : "";
            String t = node.getText() != null ? node.getText().toString().toLowerCase(Locale.ROOT) : "";
            if (d.contains(keyword) || t.contains(keyword)) {
                return node;
            }
        }
        for (int i = 0; i < node.getChildCount(); i++) {
            AccessibilityNodeInfo hit = findClickableByTextOrDescContains(node.getChild(i), keyword);
            if (hit != null) return hit;
        }
        return null;
    }

    private AccessibilityNodeInfo findInstagramComposer(AccessibilityNodeInfo root) {
        AccessibilityNodeInfo byId = findEditableById(root, "com.instagram.android:id/row_thread_composer_edittext");
        if (byId != null) return byId;
        return findEditableByHint(root, "message");
    }

    private AccessibilityNodeInfo findInstagramSearchBox(AccessibilityNodeInfo root) {
        AccessibilityNodeInfo byId = findEditableById(root, "com.instagram.android:id/search_edit_text");
        if (byId == null) byId = findEditableById(root, "com.instagram.android:id/action_bar_search_edit_text");
        if (byId != null) return byId;
        return findEditableByHint(root, "search");
    }

    private static boolean isNodeInteractable(AccessibilityNodeInfo n) {
        if (n == null) return false;
        if (n.isVisibleToUser()) return true;
        if (pendingRelockAfterWhatsAppSend || JarvisFloatingOrb.isSecureTouchShieldActive()) {
            Rect r = new Rect();
            n.getBoundsInScreen(r);
            return !r.isEmpty();
        }
        return false;
    }

    private AccessibilityNodeInfo findEditableById(AccessibilityNodeInfo root, String viewId) {
        List<AccessibilityNodeInfo> nodes = root.findAccessibilityNodeInfosByViewId(viewId);
        if (nodes == null) return null;
        for (AccessibilityNodeInfo n : nodes) {
            if (n != null && n.isEditable() && isNodeInteractable(n)) return n;
        }
        return null;
    }

    private AccessibilityNodeInfo findEditableByHint(AccessibilityNodeInfo node, String keyword) {
        if (node == null) return null;
        if (node.isEditable() && isNodeInteractable(node)) {
            CharSequence hint = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O ? node.getHintText() : null;
            CharSequence desc = node.getContentDescription();
            CharSequence text = node.getText();
            String combined = ((hint != null ? hint : "") + " " + (desc != null ? desc : "") + " " + (text != null ? text : "")).toLowerCase(Locale.ROOT);
            if (combined.contains(keyword)) return node;
        }
        for (int i = 0; i < node.getChildCount(); i++) {
            AccessibilityNodeInfo hit = findEditableByHint(node.getChild(i), keyword);
            if (hit != null) return hit;
        }
        return null;
    }

    private boolean screenContainsText(AccessibilityNodeInfo node, String query) {
        if (node == null || query.isEmpty()) return false;
        CharSequence t = node.getText();
        if (t != null && t.toString().toLowerCase(Locale.ROOT).contains(query.toLowerCase(Locale.ROOT))) {
            return true;
        }
        for (int i = 0; i < node.getChildCount(); i++) {
            if (screenContainsText(node.getChild(i), query)) return true;
        }
        return false;
    }

    private AccessibilityNodeInfo findMatchingRecipientRow(AccessibilityNodeInfo node, String recipient) {
        if (node == null || recipient.isEmpty()) return null;
        String target = recipient.toLowerCase(Locale.ROOT);
        if (!node.isEditable() && isNodeInteractable(node) && node.getText() != null) {
            String txt = node.getText().toString().toLowerCase(Locale.ROOT).trim();
            if (!txt.isEmpty() && txt.contains(target)) {
                AccessibilityNodeInfo cur = node;
                while (cur != null) {
                    if (cur.isClickable() && cur.isEnabled()) return cur;
                    cur = cur.getParent();
                }
            }
        }
        for (int i = 0; i < node.getChildCount(); i++) {
            AccessibilityNodeInfo hit = findMatchingRecipientRow(node.getChild(i), recipient);
            if (hit != null) return hit;
        }
        return null;
    }

    private AccessibilityNodeInfo findInstagramInboxButton(AccessibilityNodeInfo node) {
        if (node == null) return null;
        if (node.isVisibleToUser() && node.isEnabled() && node.isClickable() && node.getContentDescription() != null) {
            String d = node.getContentDescription().toString().toLowerCase(Locale.ROOT);
            if (d.contains("unread message") || d.contains("messaging") || d.contains("direct") || d.equals("messages")) {
                return node;
            }
        }
        for (int i = 0; i < node.getChildCount(); i++) {
            AccessibilityNodeInfo hit = findInstagramInboxButton(node.getChild(i));
            if (hit != null) return hit;
        }
        return null;
    }

    private AccessibilityNodeInfo findClickableByTextOrDesc(AccessibilityNodeInfo node, String... keywords) {
        if (node == null || keywords == null || keywords.length == 0) return null;
        if (node.isVisibleToUser() && node.isEnabled() && node.isClickable()) {
            String d = node.getContentDescription() != null ? node.getContentDescription().toString().trim().toLowerCase(Locale.ROOT) : "";
            String t = node.getText() != null ? node.getText().toString().trim().toLowerCase(Locale.ROOT) : "";
            for (String kw : keywords) {
                if (kw != null && (kw.equals(d) || kw.equals(t))) {
                    return node;
                }
            }
        }
        for (int i = 0; i < node.getChildCount(); i++) {
            AccessibilityNodeInfo hit = findClickableByTextOrDesc(node.getChild(i), keywords);
            if (hit != null) return hit;
        }
        return null;
    }

    private void tryAutoPlaySpotify() {
        if (!pendingSpotifyAutoPlay) return;
        long now = System.currentTimeMillis();
        if (now > pendingSpotifyDeadlineMs) {
            pendingSpotifyAutoPlay = false;
            return;
        }
        // Do NOT mistake Jarvis's own STREAM_MUSIC TTS for active Spotify music playback
        if (JarvisBackgroundService.isTtsSpeaking || (now - JarvisBackgroundService.lastTtsEndMs < 750L)) {
            handler.postDelayed(this::tryAutoPlaySpotify, 600L);
            return;
        }
        if (now - lastSpotifyActionMs < 780L) return;

        try {
            AccessibilityNodeInfo root = getRootInActiveWindow();
            if (root == null || root.getPackageName() == null) return;
            if (!"com.spotify.music".equals(root.getPackageName().toString())) return;

            // If Spotify itself already shows an active Pause control, music is playing -> disarm cleanly
            AccessibilityNodeInfo pauseOrPlay = findClickableById(root, "com.spotify.music:id/play_pause_button");
            if (pauseOrPlay != null) {
                String pDesc = pauseOrPlay.getContentDescription() != null
                    ? pauseOrPlay.getContentDescription().toString().toLowerCase(Locale.ROOT)
                    : "";
                if (pDesc.contains("pause") && (pendingSpotifyQuery.isEmpty() || spotifyStage >= 1)) {
                    pendingSpotifyAutoPlay = false;
                    return;
                }
            }

            AccessibilityNodeInfo playBtn = findExactPlayButton(root);
            if (playBtn != null && (pendingSpotifyQuery.isEmpty() || spotifyStage >= 1)) {
                lastSpotifyActionMs = now;
                pendingSpotifyAutoPlay = false;
                if (!playBtn.performAction(AccessibilityNodeInfo.ACTION_CLICK)) {
                    tapNodePhysically(playBtn);
                }
                return;
            }

            if (!pendingSpotifyQuery.isEmpty() && spotifyStage == 0) {
                AccessibilityNodeInfo row = findSongResultRow(root, pendingSpotifyQuery);
                if (row != null) {
                    lastSpotifyActionMs = now;
                    spotifyStage = 1;
                    if (!row.performAction(AccessibilityNodeInfo.ACTION_CLICK)) {
                        tapNodePhysically(row);
                    }
                    handler.postDelayed(this::tryAutoPlaySpotify, 900L);
                    return;
                }
            }

            if (playBtn != null && (pendingSpotifyQuery.isEmpty() || now > (pendingSpotifyDeadlineMs - 4500L))) {
                lastSpotifyActionMs = now;
                pendingSpotifyAutoPlay = false;
                if (!playBtn.performAction(AccessibilityNodeInfo.ACTION_CLICK)) {
                    tapNodePhysically(playBtn);
                }
            }
        } catch (Exception ignored) {
        }
    }

    private void tryAutoPlayYouTube() {
        if (!pendingYouTubeAutoPlay) return;
        long now = System.currentTimeMillis();
        if (now > pendingYouTubeDeadlineMs) {
            pendingYouTubeAutoPlay = false;
            return;
        }
        if (now - lastYouTubeActionMs < 880L) return;

        try {
            AccessibilityNodeInfo root = getRootInActiveWindow();
            if (root == null || root.getPackageName() == null) return;
            if (!"com.google.android.youtube".equals(root.getPackageName().toString())) return;

            // If YouTube watch player is already open and showing playback controls, stop auto-clicking
            if (findClickableById(root, "com.google.android.youtube:id/player_view") != null
                    || findClickableById(root, "com.google.android.youtube:id/like_button") != null
                    || findClickableById(root, "com.google.android.youtube:id/subscribe_button") != null) {
                pendingYouTubeAutoPlay = false;
                return;
            }

            AccessibilityNodeInfo bestCard = findBestYouTubeVideoCard(root, pendingYouTubeQuery);
            if (bestCard != null) {
                lastYouTubeActionMs = now;
                pendingYouTubeAutoPlay = false;
                if (!bestCard.performAction(AccessibilityNodeInfo.ACTION_CLICK)) {
                    tapNodePhysically(bestCard);
                }
            }
        } catch (Exception ignored) {
        }
    }

    private AccessibilityNodeInfo findBestYouTubeVideoCard(AccessibilityNodeInfo root, String query) {
        if (root == null) return null;
        String[] tokens = query != null
            ? query.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9\\\\s]", " ").trim().split("\\\\s+")
            : new String[0];
        AccessibilityNodeInfo[] bestHolder = new AccessibilityNodeInfo[]{ null };
        int[] bestScore = new int[]{ -1 };
        scanYouTubeNodes(root, tokens, bestHolder, bestScore);
        return bestHolder[0];
    }

    private void scanYouTubeNodes(AccessibilityNodeInfo node, String[] tokens, AccessibilityNodeInfo[] bestHolder, int[] bestScore) {
        if (node == null) return;
        if (node.isVisibleToUser() && node.isEnabled() && node.isClickable() && !node.isEditable()) {
            Rect r = new Rect();
            node.getBoundsInScreen(r);
            if (r.top >= 220 && r.width() >= 280 && r.height() >= 140) {
                StringBuilder sb = new StringBuilder();
                collectNodeTextBrief(node, sb, 0);
                String combined = sb.toString().toLowerCase(Locale.ROOT).trim();
                if (!combined.isEmpty()
                        && !combined.contains("sponsored")
                        && !combined.contains("ad ·")
                        && !combined.contains("visit site")
                        && !combined.contains("install")
                        && !combined.contains("shop now")
                        && !combined.contains("action menu")
                        && !combined.contains("add to queue")
                        && !combined.contains("voice search")
                        && !combined.contains("filters")
                        && !combined.contains("shorts")
                        && !combined.equals("home")
                        && !combined.equals("subscriptions")
                        && !combined.equals("you")) {
                    boolean looksLikeVideo =
                        combined.contains("views")
                            || combined.contains("ago")
                            || combined.contains("minute")
                            || combined.contains("second")
                            || combined.contains("hour")
                            || combined.contains("व्यू")
                            || combined.contains("मिनट")
                            || combined.contains("घंटे")
                            || combined.contains("पहले")
                            || (r.height() >= 220 && r.width() >= 480);
                    if (looksLikeVideo) {
                        int score = 10;
                        for (String tok : tokens) {
                            if (tok.length() >= 3 && combined.contains(tok)) {
                                score += 12;
                            }
                        }
                        if (score > bestScore[0]) {
                            bestScore[0] = score;
                            bestHolder[0] = node;
                        }
                    }
                }
            }
        }
        for (int i = 0; i < node.getChildCount(); i++) {
            scanYouTubeNodes(node.getChild(i), tokens, bestHolder, bestScore);
        }
    }

    private void collectNodeTextBrief(AccessibilityNodeInfo node, StringBuilder sb, int depth) {
        if (node == null || depth > 3 || sb.length() > 360) return;
        if (node.getContentDescription() != null) {
            sb.append(node.getContentDescription()).append(' ');
        }
        if (node.getText() != null) {
            sb.append(node.getText()).append(' ');
        }
        for (int i = 0; i < node.getChildCount(); i++) {
            collectNodeTextBrief(node.getChild(i), sb, depth + 1);
        }
    }

    private AccessibilityNodeInfo findExactPlayButton(AccessibilityNodeInfo root) {
        if (root == null) return null;
        String[] playIds = new String[]{
            "com.spotify.music:id/play_pause_button",
            "com.spotify.music:id/button_play",
            "com.spotify.music:id/play_button",
            "com.google.android.apps.youtube.music:id/play_button",
            "com.google.android.apps.youtube.music:id/fab_play"
        };
        for (String id : playIds) {
            AccessibilityNodeInfo btn = findClickableById(root, id);
            if (btn != null) {
                String d = btn.getContentDescription() != null ? btn.getContentDescription().toString().toLowerCase(Locale.ROOT) : "";
                if (!d.contains("pause")) {
                    return btn;
                }
            }
        }
        return findExactPlayButtonRecursive(root);
    }

    private AccessibilityNodeInfo findExactPlayButtonRecursive(AccessibilityNodeInfo node) {
        if (node == null) return null;
        if (node.isVisibleToUser() && node.isEnabled() && node.isClickable() && !node.isEditable()) {
            String d = node.getContentDescription() != null ? node.getContentDescription().toString().trim().toLowerCase(Locale.ROOT) : "";
            String t = node.getText() != null ? node.getText().toString().trim().toLowerCase(Locale.ROOT) : "";
            String combined = d.isEmpty() ? t : d;
            if (!combined.isEmpty()
                    && !combined.contains("playlist")
                    && !combined.contains("player")
                    && !combined.contains("display")
                    && !combined.contains("autoplay")
                    && !combined.contains("play store")
                    && !combined.contains("pause")
                    && ("play".equals(combined)
                        || "shuffle play".equals(combined)
                        || combined.startsWith("play ")
                        || "चलाएं".equals(combined)
                        || "बजाएं".equals(combined))) {
                return node;
            }
        }
        for (int i = 0; i < node.getChildCount(); i++) {
            AccessibilityNodeInfo hit = findExactPlayButtonRecursive(node.getChild(i));
            if (hit != null) return hit;
        }
        return null;
    }

    private boolean matchesSongTokens(String txtLower, String queryLower) {
        if (txtLower.contains(queryLower)) return true;
        String[] tokens = queryLower.split("\\\\s+");
        int significant = 0;
        int matched = 0;
        for (String tok : tokens) {
            if (tok.length() >= 3) {
                significant++;
                if (txtLower.contains(tok)) {
                    matched++;
                }
            }
        }
        return significant >= 2 && matched * 10 >= significant * 6;
    }

    private AccessibilityNodeInfo findSongResultRow(AccessibilityNodeInfo node, String query) {
        if (node == null || query.isEmpty()) return null;
        String target = query.toLowerCase(Locale.ROOT).trim();
        if (!node.isEditable() && node.isVisibleToUser()) {
            String txt = node.getText() != null ? node.getText().toString().trim() : "";
            String desc = node.getContentDescription() != null ? node.getContentDescription().toString().trim() : "";
            String merged = (txt + " " + desc).toLowerCase(Locale.ROOT).trim();
            if (!merged.isEmpty()
                    && !merged.startsWith("search ")
                    && !merged.equals("search")
                    && !merged.equals("show all")
                    && !merged.equals("see all")
                    && !merged.equals("lyrics")
                    && matchesSongTokens(merged, target)) {
                AccessibilityNodeInfo cur = node;
                while (cur != null) {
                    if (cur.isClickable() && cur.isEnabled() && !cur.isEditable()) {
                        Rect r = new Rect();
                        cur.getBoundsInScreen(r);
                        if (r.height() >= 64 && r.width() >= 180) {
                            return cur;
                        }
                    }
                    cur = cur.getParent();
                }
            }
        }
        for (int i = 0; i < node.getChildCount(); i++) {
            AccessibilityNodeInfo hit = findSongResultRow(node.getChild(i), query);
            if (hit != null) return hit;
        }
        return null;
    }

    private void completePhoneUnlockIfUnlocked() {
        pendingPhoneUnlock = false;
        pendingUnlockPin = "";
        Runnable task = pendingPostUnlockTask;
        pendingPostUnlockTask = null;
        JarvisBackgroundService.setDeferredPostUnlockTask(null);
        if (pendingRelockAfterWhatsAppSend) {
            hasSeenWhatsAppDuringSecureDispatch = false;
            hasSeenWhatsAppComposer = false;
            secureDispatchArmedAtMs = System.currentTimeMillis();
            JarvisFloatingOrb.showSecureTouchShield(this, "Sending busy message — Screen touch locked");
            armHardSecurityRelockTimeout(28000L);
            handler.removeCallbacks(whatsappRetryPollRunnable);
            handler.postDelayed(whatsappRetryPollRunnable, 550L);
        }
        if (task != null) {
            handler.postDelayed(task, 140L);
        }
    }

    private void tryUnlockKeyguard() {
        if (!pendingPhoneUnlock) return;
        long now = System.currentTimeMillis();
        if (now > pendingUnlockDeadlineMs) {
            pendingPhoneUnlock = false;
            pendingUnlockPin = "";
            pendingPostUnlockTask = null;
            return;
        }
        try {
            KeyguardManager km = (KeyguardManager) getSystemService(Context.KEYGUARD_SERVICE);
            if (km != null && !km.isKeyguardLocked()) {
                completePhoneUnlockIfUnlocked();
                return;
            }
            if (now - lastUnlockActionMs < 180L) return;

            if (!pendingUnlockPin.isEmpty()) {
                AccessibilityNodeInfo root = getRootInActiveWindow();
                if (root != null) {
                    AccessibilityNodeInfo firstKey = findPinDigitNode(root, String.valueOf(pendingUnlockPin.charAt(0)));
                    if (firstKey != null) {
                        if (unlockDigitsTyped) return;
                        unlockDigitsTyped = true;
                        lastUnlockActionMs = now;
                        final String pinCopy = pendingUnlockPin;
                        for (int i = 0; i < pinCopy.length(); i++) {
                            final String digit = String.valueOf(pinCopy.charAt(i));
                            handler.postDelayed(() -> {
                                AccessibilityNodeInfo r = getRootInActiveWindow();
                                if (r == null) return;
                                AccessibilityNodeInfo keyNode = findPinDigitNode(r, digit);
                                if (keyNode != null) {
                                    lastProgrammaticActionAtMs = System.currentTimeMillis();
                                    keyNode.performAction(AccessibilityNodeInfo.ACTION_CLICK);
                                }
                            }, i * 48L);
                        }
                        handler.postDelayed(() -> {
                            AccessibilityNodeInfo r = getRootInActiveWindow();
                            if (r != null) {
                                AccessibilityNodeInfo enterBtn = findPinEnterNode(r);
                                if (enterBtn != null) {
                                    lastProgrammaticActionAtMs = System.currentTimeMillis();
                                    enterBtn.performAction(AccessibilityNodeInfo.ACTION_CLICK);
                                }
                            }
                        }, pinCopy.length() * 48L + 80L);
                        long[] verifyDelays = new long[]{
                            pinCopy.length() * 48L + 380L,
                            pinCopy.length() * 48L + 820L,
                            pinCopy.length() * 48L + 1350L
                        };
                        for (int vIdx = 0; vIdx < verifyDelays.length; vIdx++) {
                            final boolean finalAttempt = (vIdx == verifyDelays.length - 1);
                            handler.postDelayed(() -> {
                                if (!pendingPhoneUnlock) return;
                                KeyguardManager kmCheck = (KeyguardManager) getSystemService(Context.KEYGUARD_SERVICE);
                                if (kmCheck == null || !kmCheck.isKeyguardLocked()) {
                                    completePhoneUnlockIfUnlocked();
                                } else if (finalAttempt) {
                                    unlockDigitsTyped = false;
                                }
                            }, verifyDelays[vIdx]);
                        }
                        return;
                    }
                }
            }

            // Swipe up on lock screen cover to unlock (swipe-only) or reveal keypad (reliable Samsung One UI swipe)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                lastUnlockActionMs = now;
                DisplayMetrics dm = getResources().getDisplayMetrics();
                float cx = dm.widthPixels * 0.5f;
                float startY = dm.heightPixels * 0.85f;
                float endY = dm.heightPixels * 0.20f;
                Path swipePath = new Path();
                swipePath.moveTo(cx, startY);
                swipePath.lineTo(cx, endY);
                GestureDescription.StrokeDescription stroke = new GestureDescription.StrokeDescription(swipePath, 0L, 280L);
                dispatchGesture(new GestureDescription.Builder().addStroke(stroke).build(), null, null);
                handler.postDelayed(this::tryUnlockKeyguard, 460L);
                handler.postDelayed(this::tryUnlockKeyguard, 1050L);
            }
        } catch (Exception ignored) {
        }
    }

    private AccessibilityNodeInfo findPinDigitNode(AccessibilityNodeInfo root, String digit) {
        if (root == null || digit == null) return null;
        AccessibilityNodeInfo byId = findClickableById(root, "com.android.systemui:id/key" + digit);
        if (byId != null) return byId;
        AccessibilityNodeInfo samsungById = findClickableById(root, "com.samsung.android.systemui:id/key" + digit);
        if (samsungById != null) return samsungById;
        return findDigitButtonRecursive(root, digit);
    }

    private AccessibilityNodeInfo findDigitButtonRecursive(AccessibilityNodeInfo node, String digit) {
        if (node == null) return null;
        if (node.isVisibleToUser() && node.isEnabled()) {
            String t = node.getText() != null ? node.getText().toString().trim() : "";
            String d = node.getContentDescription() != null ? node.getContentDescription().toString().trim() : "";
            boolean matchText = t.equals(digit) || t.startsWith(digit + "\\n") || t.startsWith(digit + " ");
            boolean matchDesc = d.equals(digit) || d.equalsIgnoreCase("key " + digit);
            if (matchText || matchDesc) {
                AccessibilityNodeInfo cur = node;
                while (cur != null) {
                    if (cur.isClickable() && cur.isEnabled()) return cur;
                    cur = cur.getParent();
                }
            }
        }
        for (int i = 0; i < node.getChildCount(); i++) {
            AccessibilityNodeInfo hit = findDigitButtonRecursive(node.getChild(i), digit);
            if (hit != null) return hit;
        }
        return null;
    }

    private AccessibilityNodeInfo findPinEnterNode(AccessibilityNodeInfo root) {
        String[] enterIds = new String[]{
            "com.android.systemui:id/key_enter",
            "com.android.systemui:id/btn_confirm",
            "com.samsung.android.systemui:id/key_enter",
            "com.samsung.android.systemui:id/btn_confirm"
        };
        for (String id : enterIds) {
            AccessibilityNodeInfo byId = findClickableById(root, id);
            if (byId != null) return byId;
        }
        AccessibilityNodeInfo ok = findClickableByTextOrDesc(root, "ok", "enter", "confirm", "next");
        if (ok != null) return ok;
        AccessibilityNodeInfo done = findClickableByTextOrDescContains(root, "done");
        if (done != null) return done;
        return findClickableByTextOrDescContains(root, "unlock");
    }

    private void tapNodePhysically(AccessibilityNodeInfo node) {
        if (node == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.N) return;
        try {
            Rect bounds = new Rect();
            node.getBoundsInScreen(bounds);
            if (!bounds.isEmpty() && bounds.centerX() > 0 && bounds.centerY() > 0) {
                lastProgrammaticActionAtMs = System.currentTimeMillis();
                Path tapPath = new Path();
                tapPath.moveTo(bounds.centerX(), bounds.centerY());
                GestureDescription.StrokeDescription stroke = new GestureDescription.StrokeDescription(tapPath, 0L, 60L);
                dispatchGesture(new GestureDescription.Builder().addStroke(stroke).build(), null, null);
            }
        } catch (Exception ignored) {
        }
    }

    private String readComposerTextWithoutHint(AccessibilityNodeInfo entry) {
        if (entry == null) return "";
        String currentText = entry.getText() != null ? entry.getText().toString().trim() : "";
        if (currentText.isEmpty()) return "";
        CharSequence hintCs = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O ? entry.getHintText() : null;
        String hintStr = hintCs != null ? hintCs.toString().trim() : "";
        if (!hintStr.isEmpty() && currentText.equalsIgnoreCase(hintStr)) {
            return "";
        }
        if ("message".equalsIgnoreCase(currentText) || "type a message".equalsIgnoreCase(currentText) || "मैसेज".equals(currentText)) {
            return pendingMessageText.equalsIgnoreCase(currentText) ? currentText : "";
        }
        return currentText;
    }

    private String normalizeWaCompare(String raw) {
        if (raw == null) return "";
        return raw.replaceAll("\\\\s+", " ").trim().toLowerCase(Locale.ROOT);
    }

    private void tryClickWhatsAppSend(String pkg) {
        if (!pendingWhatsAppSend || whatsappSendDispatched || waSendVerificationPending) {
            if (whatsappSendDispatched) pendingWhatsAppSend = false;
            return;
        }
        long now = System.currentTimeMillis();
        if (now > pendingDeadlineMs) {
            pendingWhatsAppSend = false;
            return;
        }
        AccessibilityNodeInfo root = getRootInActiveWindow();
        if (root == null) return;

        try {
            // Abort immediately (don't freeze 35s!) if WhatsApp says the number isn't on WhatsApp or invalid
            StringBuilder screenCheck = new StringBuilder();
            collectNodeTextBrief(root, screenCheck, 0);
            String screenLower = screenCheck.toString().toLowerCase(Locale.ROOT);
            boolean isWaFailureDialog = screenLower.contains("isn't on whatsapp")
                || screenLower.contains("is not on whatsapp")
                || screenLower.contains("not on whatsapp")
                || screenLower.contains("invalid phone number")
                || screenLower.contains("phone number shared via url is invalid")
                || screenLower.contains("couldn't find")
                || screenLower.contains("invite to whatsapp");
            if (isWaFailureDialog) {
                final boolean relockNow = pendingRelockAfterWhatsAppSend;
                pendingWhatsAppSend = false;
                whatsappSendDispatched = true;
                waSendVerificationPending = false;
                pendingRelockAfterWhatsAppSend = false;
                pendingMessageText = "";
                pendingContactName = "";
                hasPickedWhatsAppShare = false;
                handler.removeCallbacks(whatsappRetryPollRunnable);
                handler.removeCallbacks(hardSecurityRelockRunnable);
                AccessibilityNodeInfo okBtn = findClickableByTextOrDescContains(root, "ok");
                if (okBtn != null) okBtn.performAction(AccessibilityNodeInfo.ACTION_CLICK);
                JarvisFloatingOrb.setProgrammaticTapActive(false);
                JarvisFloatingOrb.hideSecureTouchShield();
                if (relockNow) {
                    JarvisFloatingOrb.hideNow();
                    performGlobalAction(GLOBAL_ACTION_HOME);
                    handler.postDelayed(JarvisAccessibilityService::lockPhoneScreenNow, 260L);
                }
                return;
            }

            AccessibilityNodeInfo entry = findEditableById(root, pkg + ":id/entry");
            if (entry == null) entry = findEditableById(root, "com.whatsapp:id/entry");
            if (entry == null) entry = findEditableById(root, "com.whatsapp.w4b:id/entry");
            if (entry == null) entry = findEditableByHint(root, "message");

            if (entry != null) {
                hasSeenWhatsAppComposer = true;
                if (lastSendClickMs > 0L) {
                    // Already clicked Send once for this command — never re-inject or send duplicates
                    pendingWhatsAppSend = false;
                    whatsappSendDispatched = true;
                    return;
                }

                String currentText = readComposerTextWithoutHint(entry);
                String normCurrent = normalizeWaCompare(currentText);
                String normExpected = normalizeWaCompare(pendingMessageText);
                boolean needsTextInject = !normExpected.isEmpty()
                    && (normCurrent.isEmpty() || (!normCurrent.contains(normExpected) && waTextInjectCount < 2));

                if (needsTextInject) {
                    if (now - lastTextInjectMs < 260L) return;
                    lastTextInjectMs = now;
                    waTextInjectCount++;
                    lastProgrammaticActionAtMs = now;
                    Bundle args = new Bundle();
                    args.putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, pendingMessageText);
                    entry.performAction(AccessibilityNodeInfo.ACTION_FOCUS);
                    entry.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args);
                    handler.postDelayed(() -> tryClickWhatsAppSend(pkg), 150L);
                    return;
                }

                AccessibilityNodeInfo sendBtn = findWhatsAppSendButton(root, pkg, entry);
                if (sendBtn != null && !currentText.isEmpty()) {
                    lastSendClickMs = now;
                    lastProgrammaticActionAtMs = now;
                    waSendVerificationPending = true;
                    pendingWhatsAppSend = false;
                    handler.removeCallbacks(whatsappRetryPollRunnable);
                    final boolean relockAfterSend = pendingRelockAfterWhatsAppSend;
                    final String expectedCheck = normExpected.length() > 14 ? normExpected.substring(0, 14) : normExpected;

                    boolean clicked = sendBtn.performAction(AccessibilityNodeInfo.ACTION_CLICK);
                    if (!clicked) {
                        JarvisFloatingOrb.runWithShieldPassThrough(() -> tapNodePhysically(sendBtn));
                    }

                    handler.postDelayed(() -> verifyWhatsAppSendAndFinish(pkg, expectedCheck, relockAfterSend), clicked ? 320L : 450L);
                } else if (!currentText.isEmpty()) {
                    handler.postDelayed(() -> tryClickWhatsAppSend(pkg), 160L);
                }
                return;
            }

            AccessibilityNodeInfo continueBtn = findClickableByTextOrDescContains(root, "continue to chat");
            if (continueBtn != null) {
                hasSeenWhatsAppComposer = true;
                if (now - lastClickMs >= 250L) {
                    lastClickMs = now;
                    continueBtn.performAction(AccessibilityNodeInfo.ACTION_CLICK);
                    handler.postDelayed(() -> tryClickWhatsAppSend(pkg), 180L);
                    return;
                }
            }

            // If a recipient was just checked in ACTION_SEND ContactPicker, tap the green FAB Next/Send button
            if (hasPickedWhatsAppShare) {
                AccessibilityNodeInfo fabSend = findWhatsAppSendButton(root, pkg, null);
                if (fabSend != null) {
                    if (now - lastClickMs >= 450L) {
                        lastClickMs = now;
                        hasPickedWhatsAppShare = false;
                        JarvisFloatingOrb.setIgnoreTouchWindow(900L);
                        if (!fabSend.performAction(AccessibilityNodeInfo.ACTION_CLICK)) {
                            JarvisFloatingOrb.runWithShieldPassThrough(() -> tapNodePhysically(fabSend));
                        }
                        handler.postDelayed(() -> tryClickWhatsAppSend(pkg), 420L);
                        return;
                    }
                }
            }

            // Contact Picker or Chats list: find contact row, or search by stripped name!
            if (!pendingContactName.isEmpty()) {
                if (now - lastClickMs < 280L) return;
                String strippedName = JarvisCommandHelper.stripContactHonorifics(pendingContactName);
                AccessibilityNodeInfo pickerRow = findMatchingRecipientRow(root, pendingContactName);
                if (pickerRow == null && !strippedName.isEmpty() && !strippedName.equalsIgnoreCase(pendingContactName)) {
                    pickerRow = findMatchingRecipientRow(root, strippedName);
                }
                if (pickerRow != null) {
                    lastClickMs = now;
                    pendingContactName = "";
                    hasPickedWhatsAppShare = true;
                    pickerRow.performAction(AccessibilityNodeInfo.ACTION_CLICK);
                    handler.postDelayed(() -> tryClickWhatsAppSend(pkg), 200L);
                    return;
                }

                String searchTarget = !strippedName.isEmpty() ? strippedName : pendingContactName;
                AccessibilityNodeInfo searchBox = findEditableById(root, pkg + ":id/search_src_text");
                if (searchBox == null) searchBox = findEditableById(root, "com.whatsapp:id/search_src_text");
                if (searchBox == null) searchBox = findEditableById(root, "com.whatsapp.w4b:id/search_src_text");
                if (searchBox == null) searchBox = findEditableByHint(root, "search");
                if (searchBox != null) {
                    String q = searchBox.getText() != null ? searchBox.getText().toString().trim() : "";
                    if (!q.toLowerCase(Locale.ROOT).contains(searchTarget.toLowerCase(Locale.ROOT))) {
                        lastClickMs = now;
                        Bundle args = new Bundle();
                        args.putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, searchTarget);
                        searchBox.performAction(AccessibilityNodeInfo.ACTION_FOCUS);
                        searchBox.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args);
                        handler.postDelayed(() -> tryClickWhatsAppSend(pkg), 240L);
                    }
                    return;
                }

                AccessibilityNodeInfo searchIcon = findClickableById(root, pkg + ":id/menuitem_search");
                if (searchIcon == null) searchIcon = findClickableById(root, "com.whatsapp:id/menuitem_search");
                if (searchIcon == null) searchIcon = findClickableById(root, "com.whatsapp.w4b:id/menuitem_search");
                if (searchIcon == null) searchIcon = findClickableByTextOrDescContains(root, "search");
                if (searchIcon != null) {
                    lastClickMs = now;
                    searchIcon.performAction(AccessibilityNodeInfo.ACTION_CLICK);
                    handler.postDelayed(() -> tryClickWhatsAppSend(pkg), 350L);
                }
            }
        } catch (Exception ignored) {
        }
    }

    private void verifyWhatsAppSendAndFinish(String pkg, String expectedSnippet, boolean relockAfterSend) {
        long finishDelayMs = 680L;
        try {
            AccessibilityNodeInfo root = getRootInActiveWindow();
            if (root != null) {
                AccessibilityNodeInfo entry = findEditableById(root, pkg + ":id/entry");
                if (entry == null) entry = findEditableById(root, "com.whatsapp:id/entry");
                if (entry == null) entry = findEditableById(root, "com.whatsapp.w4b:id/entry");
                if (entry == null) entry = findEditableByHint(root, "message");
                if (entry != null) {
                    String leftOver = normalizeWaCompare(readComposerTextWithoutHint(entry));
                    boolean stillUnsent = !leftOver.isEmpty() && (expectedSnippet.isEmpty() || leftOver.contains(expectedSnippet));
                    if (stillUnsent) {
                        AccessibilityNodeInfo retrySend = findWhatsAppSendButton(root, pkg, entry);
                        if (retrySend != null) {
                            finishDelayMs = 980L;
                            JarvisFloatingOrb.runWithShieldPassThrough(() -> tapNodePhysically(retrySend));
                        }
                    }
                }
            }
        } catch (Exception ignored) {
        }

        handler.postDelayed(() -> {
            whatsappSendDispatched = true;
            pendingWhatsAppSend = false;
            waSendVerificationPending = false;
            waTextInjectCount = 0;
            pendingRelockAfterWhatsAppSend = false;
            hasSeenWhatsAppDuringSecureDispatch = false;
            hasSeenWhatsAppComposer = false;
            pendingMessageText = "";
            pendingContactName = "";
            hasPickedWhatsAppShare = false;
            if (relockAfterSend) {
                handler.removeCallbacks(hardSecurityRelockRunnable);
                try {
                    JarvisFloatingOrb.setProgrammaticTapActive(false);
                    JarvisFloatingOrb.hideSecureTouchShield();
                    JarvisFloatingOrb.hideNow();
                    performGlobalAction(GLOBAL_ACTION_HOME);
                    handler.postDelayed(JarvisAccessibilityService::lockPhoneScreenNow, 260L);
                    handler.postDelayed(JarvisAccessibilityService::lockPhoneScreenNow, 850L);
                } catch (Exception ignored) {
                }
            }
        }, finishDelayMs);
    }

    private AccessibilityNodeInfo findWhatsAppSendButton(AccessibilityNodeInfo root, String pkg, AccessibilityNodeInfo entryNode) {
        String[] ids = new String[]{
            pkg + ":id/send",
            "com.whatsapp:id/send",
            "com.whatsapp.w4b:id/send",
            pkg + ":id/send_btn",
            "com.whatsapp:id/send_btn",
            pkg + ":id/conversation_entry_action_button",
            "com.whatsapp:id/conversation_entry_action_button",
            "com.whatsapp.w4b:id/conversation_entry_action_button",
            pkg + ":id/entry_action_button",
            "com.whatsapp:id/entry_action_button",
            "com.whatsapp:id/send_button"
        };
        for (String id : ids) {
            AccessibilityNodeInfo btn = findClickableById(root, id);
            if (btn != null) {
                CharSequence desc = btn.getContentDescription();
                String d = desc != null ? desc.toString().toLowerCase(Locale.ROOT) : "";
                if (!d.contains("voice") && !d.contains("record") && !d.contains("mic")) {
                    return btn;
                }
            }
        }
        AccessibilityNodeInfo byDesc = findClickableByContentDesc(root);
        if (byDesc != null) return byDesc;
        if (entryNode != null) {
            return findSendButtonNextToComposer(root, entryNode);
        }
        return null;
    }

    private AccessibilityNodeInfo findSendButtonNextToComposer(AccessibilityNodeInfo root, AccessibilityNodeInfo entryNode) {
        if (root == null || entryNode == null) return null;
        Rect entryRect = new Rect();
        entryNode.getBoundsInScreen(entryRect);
        if (entryRect.isEmpty()) return null;
        AccessibilityNodeInfo[] best = new AccessibilityNodeInfo[1];
        int[] bestRight = new int[]{ -1 };
        scanRightSideSendCandidate(root, entryRect, best, bestRight);
        return best[0];
    }

    private void scanRightSideSendCandidate(AccessibilityNodeInfo node, Rect entryRect, AccessibilityNodeInfo[] best, int[] bestRight) {
        if (node == null) return;
        if (node.isClickable() && node.isEnabled() && !node.isEditable()) {
            Rect r = new Rect();
            node.getBoundsInScreen(r);
            int maxDy = Math.max(90, entryRect.height() + 45);
            if (!r.isEmpty()
                    && r.left >= entryRect.right - 28
                    && Math.abs(r.centerY() - entryRect.centerY()) <= maxDy
                    && r.width() <= 280
                    && r.height() <= 280) {
                String idName = node.getViewIdResourceName() != null ? node.getViewIdResourceName().toLowerCase(Locale.ROOT) : "";
                String desc = node.getContentDescription() != null ? node.getContentDescription().toString().toLowerCase(Locale.ROOT) : "";
                String cls = node.getClassName() != null ? node.getClassName().toString() : "";
                String merged = idName + " " + desc;
                boolean excluded = merged.contains("voice") || merged.contains("record") || merged.contains("mic")
                    || merged.contains("camera") || merged.contains("attach") || merged.contains("emoji")
                    || merged.contains("sticker") || merged.contains("gif") || merged.contains("payment");
                if (!excluded && (cls.contains("ImageButton") || cls.contains("ImageView") || cls.contains("Button") || !desc.isEmpty() || !idName.isEmpty())) {
                    if (r.right > bestRight[0]) {
                        bestRight[0] = r.right;
                        best[0] = node;
                    }
                }
            }
        }
        for (int i = 0; i < node.getChildCount(); i++) {
            scanRightSideSendCandidate(node.getChild(i), entryRect, best, bestRight);
        }
    }

    private AccessibilityNodeInfo findClickableById(AccessibilityNodeInfo root, String viewId) {
        List<AccessibilityNodeInfo> nodes = root.findAccessibilityNodeInfosByViewId(viewId);
        if (nodes == null) return null;
        for (AccessibilityNodeInfo node : nodes) {
            if (node != null && node.isEnabled() && isNodeInteractable(node)) {
                AccessibilityNodeInfo cur = node;
                for (int depth = 0; depth < 3 && cur != null; depth++) {
                    if (cur.isClickable() && cur.isEnabled()) return cur;
                    cur = cur.getParent();
                }
                return node;
            }
        }
        return null;
    }

    private AccessibilityNodeInfo findClickableByContentDesc(AccessibilityNodeInfo node) {
        if (node == null) return null;
        CharSequence desc = node.getContentDescription();
        if (desc != null && node.isEnabled() && isNodeInteractable(node)) {
            String d = desc.toString().trim().toLowerCase(Locale.ROOT);
            if ("send".equals(d) || "send message".equals(d) || "भेजें".equals(d) || "पाठवा".equals(d) || "bhejen".equals(d) || "ارسال".equals(d) || "enviar".equals(d) || "envoyer".equals(d)) {
                AccessibilityNodeInfo cur = node;
                for (int depth = 0; depth < 3 && cur != null; depth++) {
                    if (cur.isClickable() && cur.isEnabled()) return cur;
                    cur = cur.getParent();
                }
                return node;
            }
        }
        for (int i = 0; i < node.getChildCount(); i++) {
            AccessibilityNodeInfo hit = findClickableByContentDesc(node.getChild(i));
            if (hit != null) return hit;
        }
        return null;
    }

    private void tryCameraSelfieCapture() {
        if (!pendingCameraCapture) return;
        long now = System.currentTimeMillis();
        if (now > pendingCameraDeadlineMs) {
            pendingCameraCapture = false;
            return;
        }
        if (now - lastCameraActionMs < 950L) return;
        AccessibilityNodeInfo root = getRootInActiveWindow();
        if (root == null || root.getPackageName() == null) return;
        if (!root.getPackageName().toString().toLowerCase(Locale.ROOT).contains("camera")) return;

        try {
            if (pendingWantFrontCamera && !cameraFlippedFront) {
                AccessibilityNodeInfo switchBtn = findSafeCameraSwitchFrontNode(root);
                if (switchBtn != null) {
                    lastCameraActionMs = now;
                    cameraFlippedFront = true;
                    if (!switchBtn.performAction(AccessibilityNodeInfo.ACTION_CLICK)) {
                        tapNodePhysically(switchBtn);
                    }
                    handler.postDelayed(this::tryCameraSelfieCapture, 1150L);
                    return;
                }
                cameraFlippedFront = true;
            }

            AccessibilityNodeInfo shutter = findSafeCameraShutterNode(root);
            lastCameraActionMs = now;
            pendingCameraCapture = false;
            if (shutter != null) {
                if (!shutter.performAction(AccessibilityNodeInfo.ACTION_CLICK)) {
                    tapNodePhysically(shutter);
                }
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                DisplayMetrics dm = getResources().getDisplayMetrics();
                Path p = new Path();
                p.moveTo(dm.widthPixels * 0.5f, dm.heightPixels * 0.855f);
                GestureDescription.StrokeDescription stroke = new GestureDescription.StrokeDescription(p, 0L, 65L);
                dispatchGesture(new GestureDescription.Builder().addStroke(stroke).build(), null, null);
            }
        } catch (Exception ignored) {
        }
    }

    private AccessibilityNodeInfo findSafeCameraSwitchFrontNode(AccessibilityNodeInfo node) {
        if (node == null) return null;
        if (node.isVisibleToUser() && node.isEnabled() && !node.isEditable()) {
            String t = node.getText() != null ? node.getText().toString().trim().toLowerCase(Locale.ROOT) : "";
            String d = node.getContentDescription() != null ? node.getContentDescription().toString().trim().toLowerCase(Locale.ROOT) : "";
            String merged = (t + " " + d).trim();
            if (!merged.isEmpty()
                && (merged.contains("switch to front") || merged.contains("front camera") || merged.contains("switch camera"))
                && !merged.contains("rear")
                && !merged.contains("back")
                && !merged.contains("पीछे")) {
                AccessibilityNodeInfo cur = node;
                for (int depth = 0; depth < 3 && cur != null; depth++) {
                    if (cur.isClickable() && cur.isEnabled()) return cur;
                    cur = cur.getParent();
                }
            }
        }
        for (int i = 0; i < node.getChildCount(); i++) {
            AccessibilityNodeInfo hit = findSafeCameraSwitchFrontNode(node.getChild(i));
            if (hit != null) return hit;
        }
        return null;
    }

    private AccessibilityNodeInfo findSafeCameraShutterNode(AccessibilityNodeInfo node) {
        if (node == null) return null;
        if (node.isVisibleToUser() && node.isEnabled() && !node.isEditable()) {
            String t = node.getText() != null ? node.getText().toString().trim().toLowerCase(Locale.ROOT) : "";
            String d = node.getContentDescription() != null ? node.getContentDescription().toString().trim().toLowerCase(Locale.ROOT) : "";
            String merged = (t + " " + d).trim();
            if (!merged.isEmpty()
                && (merged.contains("take picture") || merged.contains("shutter") || merged.contains("take photo") || merged.contains("capture") || merged.contains("फोटो लें") || merged.contains("शटर"))
                && !merged.contains("video")
                && !merged.contains("record")
                && !merged.contains("switch")
                && !merged.contains("gallery")
                && !merged.contains("mode")) {
                AccessibilityNodeInfo cur = node;
                for (int depth = 0; depth < 3 && cur != null; depth++) {
                    if (cur.isClickable() && cur.isEnabled()) return cur;
                    cur = cur.getParent();
                }
            }
        }
        for (int i = 0; i < node.getChildCount(); i++) {
            AccessibilityNodeInfo hit = findSafeCameraShutterNode(node.getChild(i));
            if (hit != null) return hit;
        }
        return null;
    }

    private void tryAutoTapDownloadOrInstall() {
        if (!pendingAutoDownloadTap) return;
        long now = System.currentTimeMillis();
        if (now > pendingDownloadDeadlineMs || downloadTapsCount >= 3) {
            pendingAutoDownloadTap = false;
            return;
        }
        if (now - lastDownloadTapMs < 1500L) return;
        AccessibilityNodeInfo root = getRootInActiveWindow();
        if (root == null) return;
        try {
            String[] labels = new String[]{ "install", "download", "free download", "get app", "डाउनलोड करें", "डाउनलोड", "इंस्टॉल" };
            for (String label : labels) {
                AccessibilityNodeInfo btn = findSafeDownloadButton(root, label);
                if (btn != null) {
                    lastDownloadTapMs = now;
                    downloadTapsCount++;
                    if (!btn.performAction(AccessibilityNodeInfo.ACTION_CLICK)) {
                        tapNodePhysically(btn);
                    }
                    if (downloadTapsCount >= 2) {
                        pendingAutoDownloadTap = false;
                    }
                    return;
                }
            }
            // If on Play Store search results page and Install button isn't visible yet, tap matching app card once
            String rootPkg = root.getPackageName() != null ? root.getPackageName().toString() : "";
            if ("com.android.vending".equals(rootPkg) && playStoreCardClicks == 0 && !pendingDownloadQuery.isEmpty()) {
                String cleanQ = pendingDownloadQuery
                    .replaceAll("(?i)\\\\b(?:chupchap|from\\\\s+play\\\\s*store|play\\\\s*store|download|install|app|karo|kar\\\\s*lena)\\\\b", " ")
                    .replaceAll("\\\\s+", " ")
                    .trim();
                String firstWord = cleanQ.split(" ")[0].toLowerCase(Locale.ROOT);
                if (firstWord.length() >= 3) {
                    AccessibilityNodeInfo card = findClickableByTextOrDescContains(root, firstWord);
                    if (card != null && !card.isEditable()) {
                        lastDownloadTapMs = now;
                        playStoreCardClicks++;
                        if (!card.performAction(AccessibilityNodeInfo.ACTION_CLICK)) {
                            tapNodePhysically(card);
                        }
                        handler.postDelayed(this::tryAutoTapDownloadOrInstall, 1500L);
                    }
                }
            }
        } catch (Exception ignored) {
        }
    }

    private AccessibilityNodeInfo findSafeDownloadButton(AccessibilityNodeInfo node, String keyword) {
        if (node == null) return null;
        if (node.isVisibleToUser() && node.isEnabled() && !node.isEditable()) {
            String t = node.getText() != null ? node.getText().toString().trim().toLowerCase(Locale.ROOT) : "";
            String d = node.getContentDescription() != null ? node.getContentDescription().toString().trim().toLowerCase(Locale.ROOT) : "";
            String merged = (t + " " + d).trim();
            if (!merged.isEmpty()
                && merged.contains(keyword)
                && merged.length() <= 36
                && !merged.contains("uninstall")
                && !merged.contains("downloading")
                && !merged.contains("cancel")) {
                AccessibilityNodeInfo cur = node;
                for (int depth = 0; depth < 3 && cur != null; depth++) {
                    if (cur.isClickable() && cur.isEnabled()) return cur;
                    cur = cur.getParent();
                }
            }
        }
        for (int i = 0; i < node.getChildCount(); i++) {
            AccessibilityNodeInfo hit = findSafeDownloadButton(node.getChild(i), keyword);
            if (hit != null) return hit;
        }
        return null;
    }

    private String executeUiActionInternal(String action, String target, String inputText) {
        try {
            String act = action != null ? action.trim().toLowerCase(Locale.ROOT) : "click";
            if ("back".equals(act)) {
                return performGlobalAction(GLOBAL_ACTION_BACK) ? "ok" : "failed";
            }
            if ("home".equals(act)) {
                return performGlobalAction(GLOBAL_ACTION_HOME) ? "ok" : "failed";
            }
            if ("recents".equals(act)) {
                return performGlobalAction(GLOBAL_ACTION_RECENTS) ? "ok" : "failed";
            }
            if ("notifications".equals(act)) {
                return performGlobalAction(GLOBAL_ACTION_NOTIFICATIONS) ? "ok" : "failed";
            }
            if ("quick_settings".equals(act)) {
                return performGlobalAction(GLOBAL_ACTION_QUICK_SETTINGS) ? "ok" : "failed";
            }
            if ("screenshot".equals(act)) {
                if (Build.VERSION.SDK_INT >= 28) {
                    return performGlobalAction(GLOBAL_ACTION_TAKE_SCREENSHOT) ? "ok" : "failed";
                }
                return "unsupported";
            }
            if ("lock_screen".equals(act)) {
                if (Build.VERSION.SDK_INT >= 28) {
                    return performGlobalAction(GLOBAL_ACTION_LOCK_SCREEN) ? "ok" : "failed";
                }
                return "unsupported";
            }
            if ("scroll_down".equals(act) || "scroll_up".equals(act)) {
                boolean down = "scroll_down".equals(act);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                    DisplayMetrics dm = getResources().getDisplayMetrics();
                    float cx = dm.widthPixels * 0.5f;
                    float y1 = dm.heightPixels * (down ? 0.72f : 0.28f);
                    float y2 = dm.heightPixels * (down ? 0.28f : 0.72f);
                    Path p = new Path();
                    p.moveTo(cx, y1);
                    p.lineTo(cx, y2);
                    GestureDescription.StrokeDescription stroke = new GestureDescription.StrokeDescription(p, 0L, 260L);
                    boolean ok = dispatchGesture(new GestureDescription.Builder().addStroke(stroke).build(), null, null);
                    if (ok) return "ok";
                }
                AccessibilityNodeInfo root = getRootInActiveWindow();
                AccessibilityNodeInfo scrollable = findScrollableNode(root);
                if (scrollable != null) {
                    boolean ok = scrollable.performAction(down ? AccessibilityNodeInfo.ACTION_SCROLL_FORWARD : AccessibilityNodeInfo.ACTION_SCROLL_BACKWARD);
                    if (ok) return "ok";
                }
                return "failed";
            }

            AccessibilityNodeInfo root = getRootInActiveWindow();
            if (root == null) return "no_window";

            if ("type_text".equals(act)) {
                String txt = inputText != null ? inputText : "";
                AccessibilityNodeInfo edit = findEditableNode(root, target);
                if (edit != null) {
                    Bundle args = new Bundle();
                    args.putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, txt);
                    edit.performAction(AccessibilityNodeInfo.ACTION_FOCUS);
                    boolean setOk = edit.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args);
                    return setOk ? "ok" : "failed";
                }
                return "not_found";
            }

            if ("toggle".equals(act) || "toggle_on".equals(act) || "toggle_off".equals(act)) {
                AccessibilityNodeInfo hit = findTargetUiNode(root, target);
                if (hit != null) {
                    AccessibilityNodeInfo toggleNode = findCheckableNearby(hit);
                    AccessibilityNodeInfo clickTarget = toggleNode != null ? toggleNode : hit;
                    if (clickTarget.isCheckable()) {
                        boolean currentlyChecked = clickTarget.isChecked();
                        if ("toggle_on".equals(act) && currentlyChecked) return "ok";
                        if ("toggle_off".equals(act) && !currentlyChecked) return "ok";
                    }
                    if (!clickTarget.performAction(AccessibilityNodeInfo.ACTION_CLICK)) {
                        tapNodePhysically(clickTarget);
                    }
                    return "ok";
                }
                return "not_found";
            }

            AccessibilityNodeInfo hit = findTargetUiNode(root, target);
            if (hit != null) {
                if (!hit.performAction(AccessibilityNodeInfo.ACTION_CLICK)) {
                    tapNodePhysically(hit);
                }
                return "ok";
            }
            return "not_found";
        } catch (Exception ignored) {
            return "error";
        }
    }

    private AccessibilityNodeInfo findScrollableNode(AccessibilityNodeInfo node) {
        if (node == null) return null;
        if (node.isVisibleToUser() && node.isScrollable()) return node;
        for (int i = 0; i < node.getChildCount(); i++) {
            AccessibilityNodeInfo hit = findScrollableNode(node.getChild(i));
            if (hit != null) return hit;
        }
        return null;
    }

    private AccessibilityNodeInfo findEditableNode(AccessibilityNodeInfo node, String targetHint) {
        if (node == null) return null;
        if (node.isVisibleToUser() && node.isEditable()) {
            if (targetHint == null || targetHint.trim().isEmpty()) return node;
            String h = targetHint.trim().toLowerCase(Locale.ROOT);
            String t = node.getText() != null ? node.getText().toString().toLowerCase(Locale.ROOT) : "";
            String d = node.getContentDescription() != null ? node.getContentDescription().toString().toLowerCase(Locale.ROOT) : "";
            if (t.contains(h) || d.contains(h)) return node;
        }
        for (int i = 0; i < node.getChildCount(); i++) {
            AccessibilityNodeInfo hit = findEditableNode(node.getChild(i), targetHint);
            if (hit != null) return hit;
        }
        return null;
    }

    private AccessibilityNodeInfo findCheckableNearby(AccessibilityNodeInfo node) {
        if (node == null) return null;
        if (node.isCheckable() && node.isEnabled()) return node;
        for (int i = 0; i < node.getChildCount(); i++) {
            AccessibilityNodeInfo hit = findCheckableNearby(node.getChild(i));
            if (hit != null) return hit;
        }
        return null;
    }

    private AccessibilityNodeInfo findTargetUiNode(AccessibilityNodeInfo root, String target) {
        if (root == null || target == null || target.trim().isEmpty()) return null;
        String t = target.trim().toLowerCase(Locale.ROOT);
        AccessibilityNodeInfo direct = findClickableByTextOrDescContains(root, t);
        if (direct != null) return direct;
        String[][] synonyms = new String[][]{
            {"download", "डाउनलोड"},
            {"install", "इंस्टॉल"},
            {"allow", "अनुमति"},
            {"ok", "ठीक"},
            {"next", "आगे"},
            {"skip", "छोड़ें"},
            {"search", "खोजें"},
            {"send", "भेजें"},
            {"close", "बंद"},
            {"accept", "स्वीकार"}
        };
        for (String[] pair : synonyms) {
            if (t.contains(pair[0])) {
                AccessibilityNodeInfo s = findClickableByTextOrDescContains(root, pair[1]);
                if (s != null) return s;
            } else if (t.contains(pair[1])) {
                AccessibilityNodeInfo s = findClickableByTextOrDescContains(root, pair[0]);
                if (s != null) return s;
            }
        }
        return null;
    }
}
`;
fs.writeFileSync(accessibilityPath, accessibilityCode);

// 5. Generate MainActivity.java with native bridge, Assist intent handling, Overlay/Battery/Accessibility/Assistant settings, and Service sync
const mainActivityPath = path.join(javaDir, 'MainActivity.java');
const mainActivityCode = `package com.jarvis.assistant;

import android.Manifest;
import android.app.ActivityManager;
import android.app.NotificationManager;
import android.app.SearchManager;
import android.appwidget.AppWidgetManager;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.hardware.camera2.CameraManager;
import android.hardware.display.DisplayManager;
import android.hardware.display.VirtualDisplay;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.Image;
import android.media.ImageReader;
import android.media.projection.MediaProjection;
import android.media.projection.MediaProjectionManager;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.net.wifi.WifiManager;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.graphics.PixelFormat;
import android.os.PowerManager;
import android.provider.ContactsContract;
import android.provider.MediaStore;
import android.provider.Settings;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import android.util.Base64;
import android.util.DisplayMetrics;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;
import java.io.ByteArrayOutputStream;
import java.lang.ref.WeakReference;
import java.nio.ByteBuffer;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Date;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.TimeZone;
import org.json.JSONArray;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    public static final String EXTRA_LAUNCH_MODE = "jarvis_launch_mode";
    private static final int PERMISSION_REQUEST_CODE = 1001;
    private static final int REQUEST_MEDIA_PROJECTION = 2042;
    private static final int REQUEST_PICK_OWNER_MEDIA = 2048;
    private static WeakReference<MainActivity> activeInstance = new WeakReference<>(null);
    private boolean backgroundModeEnabled = true;
    private TextToSpeech tts;
    private boolean ttsReady = false;
    private volatile String activeMainUtteranceId = "";
    private String pendingWakeCommand = "";
    private String pendingLaunchActionMode = "";
    private BroadcastReceiver speechBroadcastReceiver;
    private MediaProjection activeMediaProjection = null;
    private int projectionResultCode = 0;
    private Intent projectionResultData = null;

    public static void stopSpeakingFromService() {
        stopSpeakingFromService(true);
    }

    public static void stopSpeakingFromService(boolean notifyJs) {
        MainActivity act = activeInstance.get();
        if (act != null) {
            act.runOnUiThread(() -> {
                act.activeMainUtteranceId = "";
                JarvisBackgroundService.isTtsSpeaking = false;
                JarvisBackgroundService.lastTtsEndMs = System.currentTimeMillis();
                JarvisBackgroundService.allowBargeInStopDuringTts = false;
                if (act.tts != null) {
                    try {
                        act.tts.stop();
                    } catch (Exception ignored) {
                    }
                }
                if (notifyJs) {
                    act.dispatchJsEvent("jarvis-barge-stop", "{}");
                }
                act.dispatchJsEvent("jarvis-native-tts", "{\\"state\\":\\"end\\"}");
            });
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
        activeInstance = new WeakReference<>(this);

        enableLockScreenWakeFlags();
        requestJarvisPermissions();
        initNativeTextToSpeech();
        registerSpeechReceiver();

        if (this.bridge != null && this.bridge.getWebView() != null) {
            WebView webView = this.bridge.getWebView();
            webView.addJavascriptInterface(new JarvisNativeBridge(), "JarvisAndroid");
        }

        JarvisBackgroundService.isActivityVisible = true;
        handleWakeIntent(getIntent());
        ensureBackgroundServiceIfAllowed();
    }

    private void enableLockScreenWakeFlags() {
        // Keep the real Android Lock Screen visible when pressing the Power button!
        // Only the floating Blue Globe overlay appears over the lock screen when "Hey Jarvis" is spoken.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(false);
            setTurnScreenOn(false);
        } else {
            getWindow().clearFlags(
                WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED |
                WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
            );
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleWakeIntent(intent);
    }

    private void handleWakeIntent(Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        boolean isHardwareAssist =
            Intent.ACTION_ASSIST.equals(action) ||
            Intent.ACTION_VOICE_COMMAND.equals(action);
        boolean isAssistIntent =
            isHardwareAssist ||
            "com.jarvis.assistant.WAKE_FROM_BACKGROUND".equals(action);

        if (intent.hasExtra(EXTRA_LAUNCH_MODE)) {
            String mode = intent.getStringExtra(EXTRA_LAUNCH_MODE);
            if (mode != null && !mode.trim().isEmpty()) {
                pendingLaunchActionMode = mode.trim();
                dispatchJsEvent("jarvis-launch-action", "{\\"mode\\":" + JSONObject.quote(pendingLaunchActionMode) + "}");
            }
        } else if (isHardwareAssist) {
            pendingLaunchActionMode = "assist";
            dispatchJsEvent("jarvis-launch-action", "{\\"mode\\":\\"assist\\"}");
        }
        if (intent.hasExtra(JarvisBackgroundService.EXTRA_WAKE_COMMAND)) {
            String cmd = intent.getStringExtra(JarvisBackgroundService.EXTRA_WAKE_COMMAND);
            pendingWakeCommand = cmd != null ? cmd : "";
            dispatchJsEvent("jarvis-wake-command", "{\\"command\\":" + JSONObject.quote(pendingWakeCommand) + "}");
        } else if (isAssistIntent && !isHardwareAssist) {
            pendingWakeCommand = "__WAKE__";
            dispatchJsEvent("jarvis-wake-command", "{\\"command\\":\\"\\"}");
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQUEST_MEDIA_PROJECTION) {
            if (resultCode == RESULT_OK && data != null) {
                projectionResultCode = resultCode;
                projectionResultData = data;
                try {
                    Intent svc = new Intent(this, JarvisScreenShareService.class);
                    svc.setAction(JarvisScreenShareService.ACTION_START_PROJECTION);
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        startForegroundService(svc);
                    } else {
                        startService(svc);
                    }
                } catch (Exception ignored) {
                }
                captureViaMediaProjectionAsync();
            } else {
                String payload = "{\\"ok\\":false,\\"error\\":\\"projection_denied\\"}";
                dispatchJsEvent("jarvis-screen-snapshot", payload);
            }
        } else if (requestCode == REQUEST_PICK_OWNER_MEDIA) {
            if (resultCode == RESULT_OK && data != null && data.getData() != null) {
                Uri pickedUri = data.getData();
                try {
                    final int takeFlags = data.getFlags() & Intent.FLAG_GRANT_READ_URI_PERMISSION;
                    if (takeFlags != 0) {
                        getContentResolver().takePersistableUriPermission(pickedUri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    }
                } catch (Exception ignored) {
                }
                dispatchJsEvent("jarvis-owner-voice", "{\\"status\\":\\"listening\\",\\"message\\":\\"Extracting Siri-clarity voice tones from your video/audio...\\"}");
                JarvisVoiceAuth.enrollOwnerVoiceFromMediaUriAsync(
                    MainActivity.this,
                    pickedUri,
                    (status, message) -> {
                        String payload = "{\\"status\\":" + JSONObject.quote(status) + ",\\"message\\":" + JSONObject.quote(message) + "}";
                        dispatchJsEvent("jarvis-owner-voice", payload);
                    },
                    (level, phase) -> {
                        String lvlPayload = "{\\"level\\":" + level + ",\\"phase\\":" + JSONObject.quote(phase) + "}";
                        dispatchJsEvent("jarvis-voice-level", lvlPayload);
                    }
                );
            } else {
                dispatchJsEvent("jarvis-owner-voice", "{\\"status\\":\\"idle\\",\\"message\\":\\"Video/audio selection cancelled.\\"}");
            }
        }
    }

    private void captureViaMediaProjectionAsync() {
        try {
            if (projectionResultData == null || projectionResultCode != RESULT_OK) {
                MediaProjectionManager mpm = (MediaProjectionManager) getSystemService(MEDIA_PROJECTION_SERVICE);
                if (mpm != null) {
                    startActivityForResult(mpm.createScreenCaptureIntent(), REQUEST_MEDIA_PROJECTION);
                    return;
                }
                dispatchJsEvent("jarvis-screen-snapshot", "{\\"ok\\":false,\\"error\\":\\"projection_unavailable\\"}");
                return;
            }
            MediaProjectionManager mpm = (MediaProjectionManager) getSystemService(MEDIA_PROJECTION_SERVICE);
            if (mpm == null) {
                dispatchJsEvent("jarvis-screen-snapshot", "{\\"ok\\":false,\\"error\\":\\"projection_unavailable\\"}");
                return;
            }
            if (activeMediaProjection == null) {
                activeMediaProjection = mpm.getMediaProjection(projectionResultCode, projectionResultData);
            }
            if (activeMediaProjection == null) {
                dispatchJsEvent("jarvis-screen-snapshot", "{\\"ok\\":false,\\"error\\":\\"projection_init_failed\\"}");
                return;
            }
            DisplayMetrics dm = new DisplayMetrics();
            getWindowManager().getDefaultDisplay().getRealMetrics(dm);
            int width = Math.max(360, dm.widthPixels);
            int height = Math.max(640, dm.heightPixels);
            int density = Math.max(120, dm.densityDpi);
            ImageReader reader = ImageReader.newInstance(width, height, android.graphics.PixelFormat.RGBA_8888, 2);
            VirtualDisplay vd = activeMediaProjection.createVirtualDisplay(
                "JarvisLiveCapture",
                width, height, density,
                DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,
                reader.getSurface(), null, null
            );
            new Handler(Looper.getMainLooper()).postDelayed(() -> {
                Image img = null;
                Bitmap bmp = null;
                Bitmap cropped = null;
                Bitmap scaled = null;
                try {
                    img = reader.acquireLatestImage();
                    if (img == null) {
                        dispatchJsEvent("jarvis-screen-snapshot", "{\\"ok\\":false,\\"error\\":\\"projection_frame_empty\\"}");
                        return;
                    }
                    Image.Plane[] planes = img.getPlanes();
                    ByteBuffer buffer = planes[0].getBuffer();
                    int pixelStride = planes[0].getPixelStride();
                    int rowStride = planes[0].getRowStride();
                    int rowPadding = rowStride - pixelStride * width;
                    bmp = Bitmap.createBitmap(width + rowPadding / pixelStride, height, Bitmap.Config.ARGB_8888);
                    bmp.copyPixelsFromBuffer(buffer);
                    cropped = Bitmap.createBitmap(bmp, 0, 0, width, height);
                    int maxDim = 1080;
                    Bitmap target = cropped;
                    if (Math.max(width, height) > maxDim) {
                        float scale = (float) maxDim / Math.max(width, height);
                        scaled = Bitmap.createScaledBitmap(cropped, Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)), true);
                        target = scaled;
                    }
                    ByteArrayOutputStream baos = new ByteArrayOutputStream();
                    target.compress(Bitmap.CompressFormat.JPEG, 82, baos);
                    String b64 = Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP);
                    String dataUrl = "data:image/jpeg;base64," + b64;
                    String screenTxt = JarvisCommandHelper.getCurrentScreenText(MainActivity.this);
                    String fgPkg = JarvisAccessibilityService.getCurrentForegroundPackage();
                    String payload = "{\\"ok\\":true,\\"dataUrl\\":" + JSONObject.quote(dataUrl)
                        + ",\\"screenText\\":" + JSONObject.quote(screenTxt)
                        + ",\\"foregroundPackage\\":" + JSONObject.quote(fgPkg) + "}";
                    dispatchJsEvent("jarvis-screen-snapshot", payload);
                } catch (Throwable err) {
                    dispatchJsEvent("jarvis-screen-snapshot", "{\\"ok\\":false,\\"error\\":" + JSONObject.quote(err.getMessage() != null ? err.getMessage() : "capture_error") + "}");
                } finally {
                    if (img != null) img.close();
                    if (scaled != null) scaled.recycle();
                    if (cropped != null) cropped.recycle();
                    if (bmp != null) bmp.recycle();
                    try { vd.release(); } catch (Exception ignored) {}
                    try { reader.close(); } catch (Exception ignored) {}
                }
            }, 260L);
        } catch (Throwable err) {
            dispatchJsEvent("jarvis-screen-snapshot", "{\\"ok\\":false,\\"error\\":" + JSONObject.quote(err.getMessage() != null ? err.getMessage() : "projection_error") + "}");
        }
    }

    private void registerSpeechReceiver() {
        speechBroadcastReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                if (intent == null) return;
                String type = intent.getStringExtra("type");
                if ("state".equals(type)) {
                    boolean listening = intent.getBooleanExtra("listening", false);
                    dispatchJsEvent("jarvis-native-speech", "{\\"type\\":\\"state\\",\\"listening\\":" + listening + "}");
                } else if ("always_on".equals(type)) {
                    boolean enabled = intent.getBooleanExtra("enabled", false);
                    dispatchJsEvent("jarvis-always-on-changed", "{\\"enabled\\":" + enabled + "}");
                } else if ("barge_stop".equals(type)) {
                    dispatchJsEvent("jarvis-barge-stop", "{}");
                } else if ("result".equals(type)) {
                    boolean isFinal = intent.getBooleanExtra("isFinal", false);
                    String transcript = intent.getStringExtra("transcript");
                    if (transcript != null) {
                        dispatchJsEvent(
                            "jarvis-native-speech",
                            "{\\"type\\":\\"result\\",\\"isFinal\\":" + isFinal + ",\\"transcript\\":" + JSONObject.quote(transcript) + "}"
                        );
                    }
                }
            }
        };
        IntentFilter filter = new IntentFilter(JarvisBackgroundService.BROADCAST_SPEECH_EVENT);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            registerReceiver(speechBroadcastReceiver, filter, Context.RECEIVER_NOT_EXPORTED);
        } else {
            registerReceiver(speechBroadcastReceiver, filter);
        }
    }

    private void ensureBackgroundServiceIfAllowed() {
        SharedPreferences prefs = getSharedPreferences("jarvis_prefs", MODE_PRIVATE);
        backgroundModeEnabled = prefs.getBoolean("backgroundMode", true);
        boolean hasMic = ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
        if (backgroundModeEnabled && hasMic) {
            Intent serviceIntent = new Intent(this, JarvisBackgroundService.class);
            serviceIntent.setAction(JarvisBackgroundService.ACTION_START_LISTENING);
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    startForegroundService(serviceIntent);
                } else {
                    startService(serviceIntent);
                }
            } catch (Exception ignored) {
            }
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == PERMISSION_REQUEST_CODE) {
            ensureBackgroundServiceIfAllowed();
            boolean hasMic = ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
            if (hasMic) {
                dispatchJsEvent("jarvis-native-speech", "{\\"type\\":\\"state\\",\\"listening\\":true}");
            }
            dispatchJsEvent("jarvis-permissions-updated", "{}");
        }
    }

    private void requestJarvisPermissions() {
        List<String> needed = new ArrayList<>();
        String[] perms = new String[]{
            Manifest.permission.RECORD_AUDIO,
            Manifest.permission.CAMERA,
            Manifest.permission.CALL_PHONE,
            Manifest.permission.READ_CONTACTS,
            Manifest.permission.READ_PHONE_STATE,
            Manifest.permission.READ_CALL_LOG
        };
        for (String p : perms) {
            if (ContextCompat.checkSelfPermission(this, p) != PackageManager.PERMISSION_GRANTED) {
                needed.add(p);
            }
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.ANSWER_PHONE_CALLS) != PackageManager.PERMISSION_GRANTED) {
                needed.add(Manifest.permission.ANSWER_PHONE_CALLS);
            }
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                needed.add(Manifest.permission.POST_NOTIFICATIONS);
            }
        }
        if (!needed.isEmpty()) {
            ActivityCompat.requestPermissions(this, needed.toArray(new String[0]), PERMISSION_REQUEST_CODE);
        }
    }

    private void initNativeTextToSpeech() {
        tts = new TextToSpeech(this, status -> {
            if (status == TextToSpeech.SUCCESS) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    tts.setAudioAttributes(new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_ASSISTANT)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                        .build());
                }
                int res = tts.setLanguage(Locale.US);
                if (res == TextToSpeech.LANG_MISSING_DATA || res == TextToSpeech.LANG_NOT_SUPPORTED) {
                    int inRes = tts.setLanguage(new Locale("en", "IN"));
                    if (inRes == TextToSpeech.LANG_MISSING_DATA || inRes == TextToSpeech.LANG_NOT_SUPPORTED) {
                        tts.setLanguage(Locale.getDefault());
                    }
                }
                selectBestMainVoiceForLocale(tts, Locale.US);
                tts.setPitch(1.02f);
                tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                    @Override
                    public void onStart(String utteranceId) {
                        String curId = activeMainUtteranceId;
                        if (utteranceId == null || curId.isEmpty() || (!utteranceId.equals(curId) && !utteranceId.startsWith(curId + "#"))) {
                            return;
                        }
                        JarvisBackgroundService.isTtsSpeaking = true;
                        JarvisBackgroundService.ensureBeepStreamRestored();
                        notifyServiceTtsState(true, JarvisBackgroundService.allowBargeInStopDuringTts, JarvisBackgroundService.isWakePromptSpeaking, JarvisBackgroundService.lastSpokenTextLower);
                        dispatchJsEvent("jarvis-native-tts", "{\\"state\\":\\"start\\"}");
                    }

                    @Override
                    public void onDone(String utteranceId) {
                        String curId = activeMainUtteranceId;
                        if (utteranceId == null || curId.isEmpty() || !utteranceId.equals(curId)) {
                            return;
                        }
                        activeMainUtteranceId = "";
                        JarvisBackgroundService.isTtsSpeaking = false;
                        JarvisBackgroundService.isWakePromptSpeaking = false;
                        JarvisBackgroundService.lastTtsEndMs = System.currentTimeMillis();
                        JarvisBackgroundService.allowBargeInStopDuringTts = false;
                        notifyServiceTtsState(false, false, false, "");
                        dispatchJsEvent("jarvis-native-tts", "{\\"state\\":\\"end\\"}");
                    }

                    @Override
                    public void onError(String utteranceId) {
                        String curId = activeMainUtteranceId;
                        if (utteranceId == null || curId.isEmpty() || (!utteranceId.equals(curId) && !utteranceId.startsWith(curId + "#"))) {
                            return;
                        }
                        activeMainUtteranceId = "";
                        JarvisBackgroundService.isTtsSpeaking = false;
                        JarvisBackgroundService.isWakePromptSpeaking = false;
                        JarvisBackgroundService.lastTtsEndMs = System.currentTimeMillis();
                        JarvisBackgroundService.allowBargeInStopDuringTts = false;
                        notifyServiceTtsState(false, false, false, "");
                        dispatchJsEvent("jarvis-native-tts", "{\\"state\\":\\"end\\"}");
                    }
                });
                ttsReady = true;
            }
        });
    }

    private void selectBestMainVoiceForLocale(TextToSpeech engine, Locale targetLoc) {
        if (engine == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.LOLLIPOP) return;
        try {
            Set<Voice> voices = engine.getVoices();
            if (voices == null || voices.isEmpty()) return;
            String wantLang = targetLoc != null ? targetLoc.getLanguage().toLowerCase(Locale.ROOT) : "en";
            Voice best = null;
            int bestScore = -1;
            for (Voice v : voices) {
                if (v == null || v.getLocale() == null) continue;
                Set<String> features = v.getFeatures();
                if (features != null && features.contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)) continue;
                String vLang = v.getLocale().getLanguage().toLowerCase(Locale.ROOT);
                if (!vLang.equals(wantLang)) continue;
                String vCountry = v.getLocale().getCountry().toUpperCase(Locale.ROOT);
                String vName = v.getName() != null ? v.getName().toLowerCase(Locale.ROOT) : "";
                int score = 10;
                if (v.getQuality() >= Voice.QUALITY_VERY_HIGH) score += 45;
                else if (v.getQuality() >= Voice.QUALITY_HIGH) score += 34;
                else if (v.getQuality() >= Voice.QUALITY_NORMAL) score += 16;
                if (!v.isNetworkConnectionRequired()) score += 10;
                if ("en".equals(wantLang)) {
                    if ("IN".equals(vCountry)) score += 24;
                    else if ("GB".equals(vCountry)) score += 20;
                    else if ("US".equals(vCountry)) score += 16;
                } else if ("hi".equals(wantLang) && "IN".equals(vCountry)) {
                    score += 24;
                }
                if (vName.contains("neural") || vName.contains("natural") || vName.contains("wavenet") || vName.contains("studio") || vName.contains("enhanced") || vName.contains("siri") || vName.contains("hd")) {
                    score += 28;
                }
                if (vName.contains("iom") || vName.contains("iob") || vName.contains("rjs") || vName.contains("tpd") || vName.contains("sfb") || vName.contains("sfc") || vName.contains("enf") || vName.contains("hid") || vName.contains("sfg") || vName.contains("gba")) {
                    score += 20;
                }
                if (score > bestScore) {
                    bestScore = score;
                    best = v;
                }
            }
            if (best != null) {
                engine.setVoice(best);
            }
        } catch (Throwable ignored) {
        }
    }

    private void notifyServiceTtsState(boolean speaking, boolean allowBargeIn, boolean isWakePrompt, String spokenText) {
        try {
            Intent serviceIntent = new Intent(MainActivity.this, JarvisBackgroundService.class);
            serviceIntent.setAction(JarvisBackgroundService.ACTION_TTS_STATE);
            serviceIntent.putExtra("speaking", speaking);
            serviceIntent.putExtra("allowBargeIn", allowBargeIn);
            serviceIntent.putExtra("isWakePrompt", isWakePrompt);
            if (spokenText != null) {
                serviceIntent.putExtra("spokenText", spokenText);
            }
            startService(serviceIntent);
        } catch (Exception ignored) {
        }
    }

    private void dispatchJsEvent(String eventName, String detailJson) {
        runOnUiThread(() -> {
            if (bridge != null && bridge.getWebView() != null) {
                String js = "window.dispatchEvent(new CustomEvent('" + eventName + "', { detail: " + detailJson + " }));";
                bridge.getWebView().evaluateJavascript(js, null);
            }
        });
    }

    @Override
    public void onResume() {
        super.onResume();
        activeInstance = new WeakReference<>(this);
        JarvisBackgroundService.isActivityVisible = true;
        JarvisFloatingOrb.hideNow();
        boolean hasMic = ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
        if (!JarvisBackgroundService.isServiceRunning) {
            ensureBackgroundServiceIfAllowed();
        } else if (backgroundModeEnabled && hasMic) {
            try {
                Intent serviceIntent = new Intent(this, JarvisBackgroundService.class);
                serviceIntent.setAction(JarvisBackgroundService.ACTION_APP_RESUMED);
                startService(serviceIntent);
            } catch (Exception ignored) {
            }
        }
    }

    @Override
    public void onPause() {
        super.onPause();
        JarvisBackgroundService.notifyActivityPausedFast();
        if (backgroundModeEnabled) {
            try {
                Intent serviceIntent = new Intent(this, JarvisBackgroundService.class);
                serviceIntent.setAction(JarvisBackgroundService.ACTION_APP_PAUSED);
                if (!JarvisBackgroundService.isServiceRunning && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    startForegroundService(serviceIntent);
                } else {
                    startService(serviceIntent);
                }
            } catch (Exception ignored) {
            }
        }
    }

    @Override
    public void onDestroy() {
        JarvisBackgroundService.isActivityVisible = false;
        activeInstance = new WeakReference<>(null);
        if (speechBroadcastReceiver != null) {
            try {
                unregisterReceiver(speechBroadcastReceiver);
            } catch (Exception ignored) {
            }
        }
        if (tts != null) {
            try {
                tts.stop();
                tts.shutdown();
            } catch (Exception ignored) {
            }
        }
        super.onDestroy();
    }

    public class JarvisNativeBridge {
        private String normalizeAppToken(String value) {
            if (value == null) return "";
            return value.toLowerCase(Locale.US).replaceAll("[^a-z0-9]", "");
        }

        private String expandAppAlias(String norm) {
            if ("insta".equals(norm) || "ig".equals(norm)) return "instagram";
            if ("yt".equals(norm)) return "youtube";
            if ("wa".equals(norm)) return "whatsapp";
            if ("freefire".equals(norm) || "freefire".equals(norm) || "freefiremax".equals(norm) || "ff".equals(norm)) return "freefire";
            if ("freef".equals(norm) || "freefiree".equals(norm) || "freefiregame".equals(norm)) return "freefire";
            if ("call".equals(norm) || "dialer".equals(norm) || "phonedialer".equals(norm) || "phoneapp".equals(norm)) return "phone";
            if ("calender".equals(norm)) return "calendar";
            if ("gpay".equals(norm) || "googlepay".equals(norm)) return "gpay";
            if ("playstore".equals(norm)) return "playstore";
            if ("browser".equals(norm)) return "chrome";
            return norm;
        }

        private boolean launchPackageOrActivity(PackageManager pm, String packageName, String activityName) {
            try {
                if (packageName != null && !packageName.isEmpty()) {
                    Intent launchIntent = pm.getLaunchIntentForPackage(packageName);
                    if (launchIntent != null) {
                        launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(launchIntent);
                        return true;
                    }
                    if (activityName != null && !activityName.isEmpty()) {
                        Intent explicit = new Intent(Intent.ACTION_MAIN);
                        explicit.addCategory(Intent.CATEGORY_LAUNCHER);
                        explicit.setClassName(packageName, activityName);
                        explicit.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(explicit);
                        return true;
                    }
                }
            } catch (Exception ignored) {
            }
            return false;
        }

        private int scoreAppMatch(String rawQuery, String normQuery, String expandedQuery, String rawLabel, String normLabel, String pkgLower) {
            if (normLabel.isEmpty() && pkgLower.isEmpty()) return 0;
            if (normLabel.equals(normQuery) || (!expandedQuery.isEmpty() && normLabel.equals(expandedQuery))) return 100;
            if (rawLabel.equals(rawQuery)) return 95;
            if (!normQuery.isEmpty() && normLabel.startsWith(normQuery)) return 88;
            if (!expandedQuery.isEmpty() && normLabel.startsWith(expandedQuery)) return 86;
            if (!normQuery.isEmpty() && normLabel.contains(normQuery)) return 78;
            if (!expandedQuery.isEmpty() && normLabel.contains(expandedQuery)) return 76;
            if (!normQuery.isEmpty() && normQuery.length() >= 3 && normQuery.contains(normLabel) && normLabel.length() >= 3) return 70;
            if (!expandedQuery.isEmpty() && expandedQuery.length() >= 3 && expandedQuery.contains(normLabel) && normLabel.length() >= 3) return 68;
            if (!normQuery.isEmpty() && normQuery.length() >= 3 && pkgLower.contains(normQuery)) return 62;
            if (!expandedQuery.isEmpty() && expandedQuery.length() >= 3 && pkgLower.contains(expandedQuery)) return 60;

            String probe = expandedQuery.isEmpty() ? normQuery : expandedQuery;
            if (probe.length() >= 4 && normLabel.length() >= 4) {
                int prefixMatch = 0;
                int maxPrefix = Math.min(probe.length(), normLabel.length());
                while (prefixMatch < maxPrefix && probe.charAt(prefixMatch) == normLabel.charAt(prefixMatch)) {
                    prefixMatch++;
                }
                if (prefixMatch >= Math.max(4, Math.min(probe.length(), normLabel.length()) - 1)) {
                    return 56;
                }
                int sharedBigrams = 0;
                int totalBigrams = Math.max(1, probe.length() - 1);
                for (int i = 0; i < probe.length() - 1; i++) {
                    String bi = probe.substring(i, i + 2);
                    if (normLabel.contains(bi)) {
                        sharedBigrams++;
                    }
                }
                if ((sharedBigrams * 100) / totalBigrams >= 70) {
                    return 52;
                }
            }
            return 0;
        }

        @JavascriptInterface
        public String getInstalledApps() {
            JSONArray array = new JSONArray();
            try {
                PackageManager pm = getPackageManager();
                Intent mainIntent = new Intent(Intent.ACTION_MAIN);
                mainIntent.addCategory(Intent.CATEGORY_LAUNCHER);
                List<ResolveInfo> resolved = pm.queryIntentActivities(mainIntent, 0);
                if (resolved == null) return "[]";

                Set<String> seenPackages = new HashSet<>();
                String selfPkg = getPackageName();
                List<String[]> items = new ArrayList<>();

                for (ResolveInfo info : resolved) {
                    if (info.activityInfo == null) continue;
                    String pkg = info.activityInfo.packageName;
                    if (pkg == null || pkg.isEmpty() || pkg.equals(selfPkg) || seenPackages.contains(pkg)) continue;
                    seenPackages.add(pkg);
                    CharSequence labelSeq = info.loadLabel(pm);
                    String label = labelSeq != null ? labelSeq.toString().trim() : pkg;
                    if (label.isEmpty()) label = pkg;
                    items.add(new String[]{ label, pkg });
                }

                Collections.sort(items, (a, b) -> a[0].compareToIgnoreCase(b[0]));

                for (String[] item : items) {
                    JSONObject obj = new JSONObject();
                    obj.put("name", item[0]);
                    obj.put("packageName", item[1]);
                    array.put(obj);
                }
            } catch (Exception ignored) {
            }
            return array.toString();
        }

        @JavascriptInterface
        public boolean openApp(String packageName, String fallbackUrl) {
            return openAppByName("", packageName, fallbackUrl);
        }

        @JavascriptInterface
        public boolean openAppByName(String appQuery, String packageHintsCsv, String fallbackUrl) {
            try {
                PackageManager pm = getPackageManager();

                // 1. Try explicit package hints first (supports comma-separated candidate packages)
                if (packageHintsCsv != null && !packageHintsCsv.trim().isEmpty()) {
                    String[] candidates = packageHintsCsv.split(",");
                    for (String candidate : candidates) {
                        String pkg = candidate != null ? candidate.trim() : "";
                        if (!pkg.isEmpty() && launchPackageOrActivity(pm, pkg, null)) {
                            return true;
                        }
                    }
                }

                String rawQuery = appQuery == null ? "" : appQuery.trim().toLowerCase(Locale.US);
                String normQuery = normalizeAppToken(rawQuery);
                String expandedQuery = expandAppAlias(normQuery);

                // 2. Scan ALL installed launcher apps on device and launch best fuzzy match
                if (!normQuery.isEmpty() || !expandedQuery.isEmpty()) {
                    Intent mainIntent = new Intent(Intent.ACTION_MAIN);
                    mainIntent.addCategory(Intent.CATEGORY_LAUNCHER);
                    List<ResolveInfo> resolved = pm.queryIntentActivities(mainIntent, 0);
                    if (resolved != null) {
                        int bestScore = 0;
                        String bestPkg = null;
                        String bestActivity = null;
                        String selfPkg = getPackageName();

                        for (ResolveInfo info : resolved) {
                            if (info.activityInfo == null) continue;
                            String pkg = info.activityInfo.packageName;
                            if (pkg == null || pkg.isEmpty() || pkg.equals(selfPkg)) continue;

                            CharSequence labelSeq = info.loadLabel(pm);
                            String rawLabel = labelSeq != null ? labelSeq.toString().trim().toLowerCase(Locale.US) : "";
                            String normLabel = normalizeAppToken(rawLabel);
                            String pkgLower = pkg.toLowerCase(Locale.US);

                            int score = scoreAppMatch(rawQuery, normQuery, expandedQuery, rawLabel, normLabel, pkgLower);
                            if (score > bestScore) {
                                bestScore = score;
                                bestPkg = pkg;
                                bestActivity = info.activityInfo.name;
                            }
                        }

                        if (bestScore >= 52 && launchPackageOrActivity(pm, bestPkg, bestActivity)) {
                            return true;
                        }
                    }
                }

                // 3. Android system app intent fallbacks (Dialer/Call, Calendar, Camera, Settings, Google, Truecaller, Free Fire)
                String effective = expandedQuery.isEmpty() ? normQuery : expandedQuery;
                if ("phone".equals(effective) || "dialer".equals(effective) || "call".equals(effective) || "contacts".equals(effective)) {
                    String[] dialers = new String[]{
                        "com.google.android.dialer",
                        "com.android.dialer",
                        "com.samsung.android.dialer",
                        "com.android.contacts"
                    };
                    for (String pkg : dialers) {
                        if (launchPackageOrActivity(pm, pkg, null)) return true;
                    }
                    Intent dialIntent = new Intent(Intent.ACTION_DIAL);
                    dialIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(dialIntent);
                    return true;
                }

                if ("calendar".equals(effective)) {
                    String[] calendars = new String[]{
                        "com.google.android.calendar",
                        "com.android.calendar",
                        "com.samsung.android.calendar"
                    };
                    for (String pkg : calendars) {
                        if (launchPackageOrActivity(pm, pkg, null)) return true;
                    }
                    try {
                        Intent calSelector = Intent.makeMainSelectorActivity(Intent.ACTION_MAIN, Intent.CATEGORY_APP_CALENDAR);
                        calSelector.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(calSelector);
                        return true;
                    } catch (Exception ignored) {
                    }
                    try {
                        Intent calView = new Intent(Intent.ACTION_VIEW, Uri.parse("content://com.android.calendar/time/"));
                        calView.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(calView);
                        return true;
                    } catch (Exception ignored) {
                    }
                }

                if ("settings".equals(effective)) {
                    Intent settingsIntent = new Intent(Settings.ACTION_SETTINGS);
                    settingsIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(settingsIntent);
                    return true;
                }

                if ("google".equals(effective)) {
                    String[] googlePkgs = new String[]{
                        "com.google.android.googlequicksearchbox",
                        "com.android.chrome"
                    };
                    for (String pkg : googlePkgs) {
                        if (launchPackageOrActivity(pm, pkg, null)) return true;
                    }
                }

                if ("truecaller".equals(effective)) {
                    if (launchPackageOrActivity(pm, "com.truecaller", null)) return true;
                }

                if ("freefire".equals(effective)) {
                    if (launchPackageOrActivity(pm, "com.dts.freefireth", null)) return true;
                    if (launchPackageOrActivity(pm, "com.dts.freefiremax", null)) return true;
                }

                // 4. Web fallback if no native package exists
                if (fallbackUrl != null && !fallbackUrl.isEmpty()) {
                    Intent browserIntent = new Intent(Intent.ACTION_VIEW, Uri.parse(fallbackUrl));
                    browserIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(browserIntent);
                    return true;
                }
            } catch (Exception ignored) {
            }
            return false;
        }

        @JavascriptInterface
        public boolean openExternalUrl(String url) {
            try {
                Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(intent);
                return true;
            } catch (Exception ignored) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean searchInAppWithAutoPlay(String appId, String query, String fallbackUrl, boolean autoPlay) {
            return JarvisCommandHelper.searchInApp(MainActivity.this, appId, query, fallbackUrl, autoPlay);
        }

        @JavascriptInterface
        public boolean searchInApp(String appId, String query, String fallbackUrl) {
            return searchInAppWithAutoPlay(appId, query, fallbackUrl, false);
        }

        private String lookupRealContactPhone(String contactQuery) {
            return JarvisCommandHelper.lookupRealContactPhone(MainActivity.this, contactQuery);
        }

        @JavascriptInterface
        public boolean makePhoneCall(String phoneNumber) {
            String res = makeDirectCall(phoneNumber, "");
            return res.startsWith("ok");
        }

        @JavascriptInterface
        public String makeDirectCall(String phoneNumber, String contactName) {
            String res = JarvisCommandHelper.makeDirectCall(MainActivity.this, phoneNumber, contactName);
            if ("needs_call_permission".equals(res)) {
                runOnUiThread(() -> ActivityCompat.requestPermissions(
                    MainActivity.this,
                    new String[]{Manifest.permission.CALL_PHONE, Manifest.permission.READ_CONTACTS},
                    PERMISSION_REQUEST_CODE
                ));
            }
            return res;
        }

        @JavascriptInterface
        public boolean sendWhatsApp(String phoneNumber, String message) {
            String res = sendWhatsAppDirect(phoneNumber, message, "");
            return !res.startsWith("error");
        }

        @JavascriptInterface
        public String sendWhatsAppDirect(String phoneNumber, String message, String contactName) {
            return JarvisCommandHelper.sendWhatsAppDirect(MainActivity.this, phoneNumber, message, contactName);
        }

        @JavascriptInterface
        public String sendInstagramDirect(String recipientName, String message) {
            return JarvisCommandHelper.sendInstagramDirect(MainActivity.this, recipientName, message);
        }

        @JavascriptInterface
        public boolean playMusicOrMedia(String action, String songQuery) {
            return JarvisCommandHelper.playMusicOrMedia(MainActivity.this, action, songQuery);
        }

        @JavascriptInterface
        public String askKnowledge(String question, String langCode) {
            return JarvisKnowledgeEngine.answerQuestion(MainActivity.this, question, langCode);
        }

        @JavascriptInterface
        public String getDeviceTelemetry() {
            JSONObject obj = new JSONObject();
            try {
                Date now = new Date();
                SimpleDateFormat dateFmt = new SimpleDateFormat("EEEE, MMMM d, yyyy", Locale.US);
                SimpleDateFormat dayFmt = new SimpleDateFormat("EEEE", Locale.US);
                SimpleDateFormat timeFmt = new SimpleDateFormat("hh:mm a", Locale.US);
                obj.put("localDate", dateFmt.format(now));
                obj.put("localDay", dayFmt.format(now));
                obj.put("localTime", timeFmt.format(now));
                obj.put("timezone", TimeZone.getDefault().getID());
                obj.put("deviceModel", Build.MANUFACTURER + " " + Build.MODEL);
                obj.put("androidVersion", Build.VERSION.RELEASE);

                Intent batteryStatus = registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
                if (batteryStatus != null) {
                    int level = batteryStatus.getIntExtra(BatteryManager.EXTRA_LEVEL, -1);
                    int scale = batteryStatus.getIntExtra(BatteryManager.EXTRA_SCALE, -1);
                    int status = batteryStatus.getIntExtra(BatteryManager.EXTRA_STATUS, -1);
                    boolean isCharging =
                        status == BatteryManager.BATTERY_STATUS_CHARGING ||
                        status == BatteryManager.BATTERY_STATUS_FULL;
                    if (level >= 0 && scale > 0) {
                        obj.put("batteryLevel", Math.round((level * 100f) / scale));
                    }
                    obj.put("isCharging", isCharging);
                    int rawTemp = batteryStatus.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, -1);
                    if (rawTemp > 0) {
                        obj.put("batteryTempC", Math.round(rawTemp) / 10.0);
                    }
                    obj.put("batteryHealth", JarvisCommandHelper.getBatteryHealthLabel(
                        batteryStatus.getIntExtra(BatteryManager.EXTRA_HEALTH, BatteryManager.BATTERY_HEALTH_GOOD)
                    ));
                }

                long[] storageBytes = JarvisCommandHelper.getInternalStorageBytes();
                if (storageBytes[0] > 0 && storageBytes[1] > 0) {
                    obj.put("freeStorageGb", Math.round((storageBytes[0] / (1024.0 * 1024.0 * 1024.0)) * 10.0) / 10.0);
                    obj.put("totalStorageGb", Math.round((storageBytes[1] / (1024.0 * 1024.0 * 1024.0)) * 10.0) / 10.0);
                }

                ActivityManager am = (ActivityManager) getSystemService(ACTIVITY_SERVICE);
                if (am != null) {
                    ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo();
                    am.getMemoryInfo(mi);
                    long totalMb = mi.totalMem / (1024L * 1024L);
                    long availMb = mi.availMem / (1024L * 1024L);
                    obj.put("totalMemoryMb", totalMb);
                    obj.put("availableMemoryMb", availMb);
                    obj.put("totalMemoryGb", Math.round((mi.totalMem / (1024.0 * 1024.0 * 1024.0)) * 10.0) / 10.0);
                    obj.put("availableMemoryGb", Math.round((mi.availMem / (1024.0 * 1024.0 * 1024.0)) * 10.0) / 10.0);
                    if (totalMb > 0) {
                        obj.put("memoryUsagePercent", Math.round(((totalMb - availMb) * 100f) / totalMb));
                    }
                }

                AudioManager amAudio = (AudioManager) getSystemService(AUDIO_SERVICE);
                if (amAudio != null) {
                    int rm = amAudio.getRingerMode();
                    String ringerStr = rm == AudioManager.RINGER_MODE_SILENT
                        ? "silent"
                        : rm == AudioManager.RINGER_MODE_VIBRATE
                        ? "vibrate"
                        : "normal";
                    obj.put("ringerMode", ringerStr);
                    int maxVol = amAudio.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
                    int curVol = amAudio.getStreamVolume(AudioManager.STREAM_MUSIC);
                    if (maxVol > 0) {
                        obj.put("volumePercent", Math.round((curVol * 100f) / maxVol));
                    }
                }

                WifiManager wm = (WifiManager) getApplicationContext().getSystemService(WIFI_SERVICE);
                if (wm != null) {
                    obj.put("wifiEnabled", wm.isWifiEnabled());
                }

                ConnectivityManager cm = (ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE);
                if (cm != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    Network activeNet = cm.getActiveNetwork();
                    NetworkCapabilities caps = activeNet != null ? cm.getNetworkCapabilities(activeNet) : null;
                    boolean connected = caps != null && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
                    String netType = "none";
                    if (caps != null) {
                        if (caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)) netType = "wifi";
                        else if (caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR)) netType = "cellular";
                        else if (connected) netType = "other";
                    }
                    obj.put("networkConnected", connected);
                    obj.put("networkType", netType);
                }

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
                    obj.put("hasDndAccess", nm != null && nm.isNotificationPolicyAccessGranted());
                    obj.put("canWriteSettings", Settings.System.canWrite(MainActivity.this));
                }
            } catch (Exception ignored) {
            }
            return obj.toString();
        }

        @JavascriptInterface
        public String setRingerMode(String mode) {
            return JarvisCommandHelper.setRingerMode(MainActivity.this, mode);
        }

        @JavascriptInterface
        public boolean setPhoneVolume(int percent) {
            try {
                AudioManager am = (AudioManager) getSystemService(AUDIO_SERVICE);
                if (am == null) return false;
                int clamped = Math.max(0, Math.min(100, percent));
                int maxMusic = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
                int targetVol = Math.round((clamped * maxMusic) / 100f);
                am.setStreamVolume(AudioManager.STREAM_MUSIC, targetVol, AudioManager.FLAG_SHOW_UI);
                return true;
            } catch (Exception ignored) {
                return false;
            }
        }

        @JavascriptInterface
        public String setPhoneBrightness(int percent) {
            final int clamped = Math.max(5, Math.min(100, percent));
            runOnUiThread(() -> {
                try {
                    WindowManager.LayoutParams lp = getWindow().getAttributes();
                    lp.screenBrightness = clamped / 100f;
                    getWindow().setAttributes(lp);
                } catch (Exception ignored) {
                }
            });
            try {
                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.System.canWrite(MainActivity.this)) {
                    int value255 = Math.max(10, Math.min(255, Math.round((clamped * 255f) / 100f)));
                    Settings.System.putInt(getContentResolver(), Settings.System.SCREEN_BRIGHTNESS_MODE, Settings.System.SCREEN_BRIGHTNESS_MODE_MANUAL);
                    Settings.System.putInt(getContentResolver(), Settings.System.SCREEN_BRIGHTNESS, value255);
                    return "ok";
                }
            } catch (Exception ignored) {
            }
            return "window_only";
        }

        @JavascriptInterface
        public String controlDeviceSetting(String settingType, String action) {
            return JarvisCommandHelper.controlDeviceSetting(MainActivity.this, settingType, action);
        }

        @JavascriptInterface
        public String getDeviceContacts() {
            JSONArray array = new JSONArray();
            if (ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.READ_CONTACTS) != PackageManager.PERMISSION_GRANTED) {
                return "[]";
            }
            Cursor cursor = null;
            try {
                cursor = getContentResolver().query(
                    ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
                    new String[]{
                        ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
                        ContactsContract.CommonDataKinds.Phone.NUMBER
                    },
                    null,
                    null,
                    ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME + " ASC"
                );
                if (cursor != null) {
                    int nameIdx = cursor.getColumnIndex(ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME);
                    int numIdx = cursor.getColumnIndex(ContactsContract.CommonDataKinds.Phone.NUMBER);
                    int count = 0;
                    while (cursor.moveToNext() && count < 200) {
                        String name = nameIdx >= 0 ? cursor.getString(nameIdx) : "";
                        String phone = numIdx >= 0 ? cursor.getString(numIdx) : "";
                        if (name != null && phone != null && !name.trim().isEmpty() && !phone.trim().isEmpty()) {
                            JSONObject obj = new JSONObject();
                            obj.put("name", name.trim());
                            obj.put("phone", phone.trim());
                            array.put(obj);
                            count++;
                        }
                    }
                }
            } catch (Exception ignored) {
            } finally {
                if (cursor != null) {
                    cursor.close();
                }
            }
            return array.toString();
        }

        @JavascriptInterface
        public boolean setBackgroundMode(boolean enabled) {
            backgroundModeEnabled = enabled;
            getSharedPreferences("jarvis_prefs", MODE_PRIVATE).edit().putBoolean("backgroundMode", enabled).apply();
            try {
                Intent serviceIntent = new Intent(MainActivity.this, JarvisBackgroundService.class);
                if (enabled) {
                    serviceIntent.setAction(JarvisBackgroundService.ACTION_RELOAD_CONFIG);
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        startForegroundService(serviceIntent);
                    } else {
                        startService(serviceIntent);
                    }
                } else {
                    stopService(serviceIntent);
                }
                return true;
            } catch (Exception ignored) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean configureAssistant(String wakeWord, String langCode, boolean backgroundEnabled, boolean alwaysOnWakeWord) {
            backgroundModeEnabled = backgroundEnabled;
            SharedPreferences.Editor cfgEd = getSharedPreferences("jarvis_prefs", MODE_PRIVATE)
                .edit()
                .putString("wakeWord", wakeWord != null && !wakeWord.trim().isEmpty() ? wakeWord.trim() : "Jarvis")
                .putString("langCode", langCode != null && !langCode.trim().isEmpty() ? langCode.trim() : "en-US")
                .putBoolean("backgroundMode", backgroundEnabled)
                .putBoolean("alwaysOnWakeWord", alwaysOnWakeWord);
            if (alwaysOnWakeWord) {
                cfgEd.putBoolean("listeningDesired", true).putBoolean("userExplicitlyStopped", false);
            }
            cfgEd.apply();
            try {
                boolean hasMic = ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
                if (!hasMic && !JarvisBackgroundService.isServiceRunning) {
                    return true;
                }
                Intent serviceIntent = new Intent(MainActivity.this, JarvisBackgroundService.class);
                if (backgroundEnabled || alwaysOnWakeWord) {
                    serviceIntent.setAction(JarvisBackgroundService.ACTION_RELOAD_CONFIG);
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        startForegroundService(serviceIntent);
                    } else {
                        startService(serviceIntent);
                    }
                } else {
                    stopService(serviceIntent);
                }
                return true;
            } catch (Exception ignored) {
                return false;
            }
        }

        @JavascriptInterface
        public String getBackgroundStatus() {
            JSONObject obj = new JSONObject();
            try {
                boolean canOverlay = Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(MainActivity.this);
                boolean ignoringBattery = true;
                boolean isBgRestricted = false;
                boolean hasDndAccess = true;
                boolean canWriteSettings = true;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
                    ignoringBattery = pm != null && pm.isIgnoringBatteryOptimizations(getPackageName());
                    NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
                    hasDndAccess = nm != null && nm.isNotificationPolicyAccessGranted();
                    canWriteSettings = Settings.System.canWrite(MainActivity.this);
                }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                    ActivityManager amRestricted = (ActivityManager) getSystemService(ACTIVITY_SERVICE);
                    isBgRestricted = amRestricted != null && amRestricted.isBackgroundRestricted();
                }
                boolean hasMic = ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
                boolean hasCall = ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.CALL_PHONE) == PackageManager.PERMISSION_GRANTED;
                boolean hasContacts = ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.READ_CONTACTS) == PackageManager.PERMISSION_GRANTED;
                boolean hasAnswerCalls = Build.VERSION.SDK_INT < Build.VERSION_CODES.O
                    || ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.ANSWER_PHONE_CALLS) == PackageManager.PERMISSION_GRANTED;
                boolean hasCallLog = ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.READ_CALL_LOG) == PackageManager.PERMISSION_GRANTED;
                boolean a11yEnabled = JarvisAccessibilityService.isEnabled(MainActivity.this);
                obj.put("canDrawOverlays", canOverlay);
                obj.put("ignoringBatteryOptimizations", ignoringBattery && !isBgRestricted);
                obj.put("isBackgroundRestricted", isBgRestricted);
                obj.put("batteryWhitelistGranted", ignoringBattery);
                obj.put("hasMicPermission", hasMic);
                obj.put("hasCallPermission", hasCall);
                obj.put("hasContactsPermission", hasContacts);
                obj.put("hasAnswerCallsPermission", hasAnswerCalls);
                obj.put("hasCallLogPermission", hasCallLog);
                obj.put("hasDndAccess", hasDndAccess);
                obj.put("canWriteSettings", canWriteSettings);
                obj.put("accessibilityEnabled", a11yEnabled);
                obj.put("hasDeviceLockPin", JarvisCommandHelper.hasDeviceLockPin(MainActivity.this));
                obj.put("alwaysOnServiceRunning", JarvisBackgroundService.isServiceRunning);
                obj.put("hasOwnerVoiceProfile", JarvisVoiceAuth.hasOwnerProfile(MainActivity.this));
                obj.put("hasSleepyToneSample", JarvisVoiceAuth.hasSleepyToneSample(MainActivity.this));
                obj.put("ownerVoiceSampleCount", JarvisVoiceAuth.getOwnerProfileSampleCount(MainActivity.this));
                obj.put("ownerVoiceLockEnabled", JarvisVoiceAuth.isOwnerLockEnabled(MainActivity.this));
                obj.put("ownerCommandShieldEnabled", JarvisVoiceAuth.isOwnerCommandShieldEnabled(MainActivity.this));
                obj.put("busyCallAutoEnabled", JarvisCommandHelper.isBusyCallAutoEnabled(MainActivity.this));
                obj.put("busyCallReason", JarvisCommandHelper.getBusyCallReason(MainActivity.this));
                obj.put("hasNotificationListenerPermission", JarvisNotificationListenerService.isPermissionGranted(MainActivity.this));
                obj.put("autoReadNotifications", JarvisCommandHelper.isAutoReadNotifications(MainActivity.this));
                obj.put("autoHangupAfterBusyCall", JarvisCommandHelper.isAutoHangupAfterBusyCall(MainActivity.this));
                obj.put("autoWhatsAppAfterBusyCall", JarvisCommandHelper.isAutoWhatsAppAfterBusyCall(MainActivity.this));
                obj.put("busyCallWhatsAppMessage", JarvisCommandHelper.getBusyCallWhatsAppMessage(MainActivity.this));
                obj.put("proactiveCoachEnabled", JarvisCommandHelper.isProactiveCoachEnabled(MainActivity.this));
                obj.put("screenBreakMinutes", JarvisCommandHelper.getScreenBreakMinutes(MainActivity.this));
                obj.put("screenBreakMessage", JarvisCommandHelper.getScreenBreakMessage(MainActivity.this));
                obj.put("customSuggestionsJson", JarvisCommandHelper.getCustomSuggestionsJson(MainActivity.this));
                obj.put("hasOwnerFaceProfile", JarvisFaceAuth.hasOwnerFace(MainActivity.this));
                obj.put("faceWakeUnlockEnabled", JarvisFaceAuth.isFaceWakeUnlockEnabled(MainActivity.this));
                obj.put("customServerUrl", getSharedPreferences("jarvis_prefs", MODE_PRIVATE).getString("customServerUrl", ""));
            } catch (Exception ignored) {
            }
            return obj.toString();
        }

        @JavascriptInterface
        public boolean setCustomServerUrl(String url) {
            try {
                String clean = url != null ? url.trim().replaceAll("/+$", "") : "";
                getSharedPreferences("jarvis_prefs", MODE_PRIVATE)
                    .edit()
                    .putString("customServerUrl", clean)
                    .apply();
                return true;
            } catch (Exception ignored) {
                return false;
            }
        }

        @JavascriptInterface
        public String getCustomServerUrl() {
            try {
                return getSharedPreferences("jarvis_prefs", MODE_PRIVATE).getString("customServerUrl", "");
            } catch (Exception ignored) {
                return "";
            }
        }

        @JavascriptInterface
        public boolean requestAccessibilityPermission() {
            try {
                Intent intent = new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS);
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(intent);
                return true;
            } catch (Exception ignored) {
            }
            return false;
        }

        @JavascriptInterface
        public boolean requestDndPermission() {
            try {
                Intent intent = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                    ? new Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS)
                    : new Intent(Settings.ACTION_SOUND_SETTINGS);
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(intent);
                return true;
            } catch (Exception ignored) {
            }
            return false;
        }

        @JavascriptInterface
        public boolean requestWriteSettingsPermission() {
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    Intent intent = new Intent(
                        Settings.ACTION_MANAGE_WRITE_SETTINGS,
                        Uri.parse("package:" + getPackageName())
                    );
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(intent);
                    return true;
                }
            } catch (Exception ignored) {
            }
            return false;
        }

        @JavascriptInterface
        public boolean requestCorePermissions() {
            try {
                runOnUiThread(MainActivity.this::requestJarvisPermissions);
                return true;
            } catch (Exception ignored) {
            }
            return false;
        }

        @JavascriptInterface
        public boolean moveToBackgroundStandby() {
            try {
                ensureBackgroundServiceIfAllowed();
                runOnUiThread(() -> moveTaskToBack(true));
                return true;
            } catch (Exception ignored) {
            }
            return false;
        }

        @JavascriptInterface
        public boolean requestOverlayPermission() {
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    Intent intent = new Intent(
                        Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                        Uri.parse("package:" + getPackageName())
                    );
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(intent);
                    return true;
                }
            } catch (Exception ignored) {
            }
            return false;
        }

        @JavascriptInterface
        public boolean requestBatteryOptimization() {
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
                    boolean alreadyWhitelisted = pm != null && pm.isIgnoringBatteryOptimizations(getPackageName());
                    boolean isBgRestricted = false;
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                        ActivityManager amRestricted = (ActivityManager) getSystemService(ACTIVITY_SERVICE);
                        isBgRestricted = amRestricted != null && amRestricted.isBackgroundRestricted();
                    }
                    if (!alreadyWhitelisted) {
                        try {
                            Intent intent = new Intent(
                                Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
                                Uri.parse("package:" + getPackageName())
                            );
                            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                            startActivity(intent);
                            return true;
                        } catch (Exception ignored) {
                        }
                    }
                    if (alreadyWhitelisted && !isBgRestricted) {
                        return openAppBatteryUnrestrictedSettings();
                    }
                    return openAppBatteryUnrestrictedSettings();
                }
            } catch (Exception ignored) {
            }
            return openAppBatteryUnrestrictedSettings();
        }

        @JavascriptInterface
        public boolean openAppBatteryUnrestrictedSettings() {
            runOnUiThread(() -> {
                try {
                    android.widget.Toast.makeText(
                        MainActivity.this,
                        "Battery -> Unrestricted (Always Allow Background) select karein",
                        android.widget.Toast.LENGTH_LONG
                    ).show();
                } catch (Exception ignored) {
                }
            });
            try {
                Intent appDetails = new Intent(
                    Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                    Uri.parse("package:" + getPackageName())
                );
                appDetails.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(appDetails);
                return true;
            } catch (Exception e) {
                try {
                    Intent fallback = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
                    fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(fallback);
                    return true;
                } catch (Exception ignored) {
                }
            }
            return false;
        }

        @JavascriptInterface
        public boolean openDefaultAssistantSettings() {
            try {
                Intent intent = new Intent(Settings.ACTION_VOICE_INPUT_SETTINGS);
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(intent);
                return true;
            } catch (Exception e) {
                try {
                    Intent fallback = new Intent(
                        Build.VERSION.SDK_INT >= Build.VERSION_CODES.N
                            ? Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS
                            : Settings.ACTION_SETTINGS
                    );
                    fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(fallback);
                    return true;
                } catch (Exception ignored) {
                }
            }
            return false;
        }

        @JavascriptInterface
        public void setTtsSpeakingState(boolean speaking) {
            JarvisBackgroundService.isTtsSpeaking = speaking;
            if (speaking) {
                JarvisBackgroundService.ensureBeepStreamRestored();
            } else {
                JarvisBackgroundService.isWakePromptSpeaking = false;
                JarvisBackgroundService.lastTtsEndMs = System.currentTimeMillis();
                JarvisBackgroundService.allowBargeInStopDuringTts = false;
            }
            notifyServiceTtsState(speaking, JarvisBackgroundService.allowBargeInStopDuringTts, JarvisBackgroundService.isWakePromptSpeaking, JarvisBackgroundService.lastSpokenTextLower);
        }

        @JavascriptInterface
        public String consumePendingWakeCommand() {
            String cmd = pendingWakeCommand;
            pendingWakeCommand = "";
            if ("__WAKE__".equals(cmd)) {
                return "";
            }
            return cmd != null ? cmd : "";
        }

        @JavascriptInterface
        public boolean startNativeListening() {
            if (ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                runOnUiThread(MainActivity.this::requestJarvisPermissions);
                return false;
            }
            try {
                Intent serviceIntent = new Intent(MainActivity.this, JarvisBackgroundService.class);
                serviceIntent.setAction(JarvisBackgroundService.ACTION_START_LISTENING);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    startForegroundService(serviceIntent);
                } else {
                    startService(serviceIntent);
                }
                return true;
            } catch (Exception ignored) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean stopNativeListening() {
            try {
                Intent serviceIntent = new Intent(MainActivity.this, JarvisBackgroundService.class);
                serviceIntent.setAction(JarvisBackgroundService.ACTION_STOP_LISTENING);
                startService(serviceIntent);
                return true;
            } catch (Exception ignored) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean openNativeCommandWindow(long durationMs) {
            if (ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                return false;
            }
            try {
                Intent serviceIntent = new Intent(MainActivity.this, JarvisBackgroundService.class);
                serviceIntent.setAction(JarvisBackgroundService.ACTION_OPEN_COMMAND_WINDOW);
                serviceIntent.putExtra("durationMs", durationMs);
                startService(serviceIntent);
                return true;
            } catch (Exception ignored) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean closeNativeCommandWindow() {
            try {
                Intent serviceIntent = new Intent(MainActivity.this, JarvisBackgroundService.class);
                serviceIntent.setAction(JarvisBackgroundService.ACTION_CLOSE_COMMAND_WINDOW);
                startService(serviceIntent);
                return true;
            } catch (Exception ignored) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean speakNativeText(String text, String langCode, float rate, float pitch) {
            String cleanSpeak = text != null ? text.trim() : "";
            boolean isWakePrompt = cleanSpeak.matches("^(?i)(yes[,\\\\s]*sir!?|जी\\\\s*सर!?)$");
            boolean allowBargeIn = !isWakePrompt && cleanSpeak.length() >= 8;
            return speakNativeTextWithOptions(text, langCode, rate, pitch, allowBargeIn);
        }

        @JavascriptInterface
        public boolean speakNativeTextWithOptions(String text, String langCode, float rate, float pitch, boolean requestedAllowBargeIn) {
            if (!ttsReady || tts == null || text == null || text.trim().isEmpty()) {
                return false;
            }
            try {
                JarvisBackgroundService.ensureBeepStreamRestored();
                AudioManager amSpeak = (AudioManager) getSystemService(AUDIO_SERVICE);
                if (amSpeak != null) {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                        try {
                            if (amSpeak.isStreamMute(AudioManager.STREAM_MUSIC)) {
                                amSpeak.adjustStreamVolume(AudioManager.STREAM_MUSIC, AudioManager.ADJUST_UNMUTE, 0);
                            }
                        } catch (Throwable ignored) {
                        }
                    }
                    try {
                        if (amSpeak.getStreamVolume(AudioManager.STREAM_MUSIC) == 0) {
                            int maxMusic = amSpeak.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
                            if (maxMusic > 0) {
                                amSpeak.setStreamVolume(AudioManager.STREAM_MUSIC, Math.max(1, (maxMusic * 55) / 100), 0);
                            }
                        }
                    } catch (Throwable ignored) {
                    }
                }
                String sanitizedSpeak = text
                    .replaceAll("https?://(?:www\\\\.)?([^\\\\s/]+)[^\\\\s]*", "$1")
                    .replaceAll("[*#_~\\\\x60]+", "")
                    .replaceAll("\\\\s*(?://|\\\\|)\\\\s*", ", ")
                    .replaceAll("\\\\s+", " ")
                    .trim();
                final String cleanSpeak = sanitizedSpeak.isEmpty() ? text.trim() : sanitizedSpeak;
                final boolean isWakePrompt = cleanSpeak.matches("^(?i)(yes[,\\\\s]*sir!?|जी\\\\s*सर!?)$");
                final boolean allowBargeIn = requestedAllowBargeIn && !isWakePrompt && cleanSpeak.length() >= 8;
                JarvisBackgroundService.lastSpokenTextLower = cleanSpeak.toLowerCase(Locale.ROOT);
                JarvisBackgroundService.isWakePromptSpeaking = isWakePrompt;
                JarvisBackgroundService.allowBargeInStopDuringTts = allowBargeIn;

                final List<String> chunks = new ArrayList<>();
                int maxChunk = 3400;
                int startIdx = 0;
                while (startIdx < cleanSpeak.length()) {
                    int endIdx = Math.min(cleanSpeak.length(), startIdx + maxChunk);
                    if (endIdx < cleanSpeak.length()) {
                        int breakIdx = Math.max(
                            cleanSpeak.lastIndexOf('.', endIdx),
                            Math.max(cleanSpeak.lastIndexOf('।', endIdx), cleanSpeak.lastIndexOf(' ', endIdx))
                        );
                        if (breakIdx > startIdx + 200) {
                            endIdx = breakIdx + 1;
                        }
                    }
                    String part = cleanSpeak.substring(startIdx, endIdx).trim();
                    if (!part.isEmpty()) {
                        chunks.add(part);
                    }
                    startIdx = endIdx;
                }
                if (chunks.isEmpty()) {
                    chunks.add(cleanSpeak);
                }

                final String sessionUttId = "jarvis-utterance-" + System.currentTimeMillis();
                activeMainUtteranceId = sessionUttId;
                JarvisBackgroundService.isTtsSpeaking = true;
                notifyServiceTtsState(true, allowBargeIn, isWakePrompt, cleanSpeak);

                final String safeLangCode = langCode != null ? langCode.trim() : "";
                final float safeRate = Math.max(0.55f, Math.min(1.85f, rate));
                final float safePitch = Math.max(0.80f, Math.min(1.35f, pitch < 0.85f ? 1.0f : pitch));

                runOnUiThread(() -> {
                    try {
                        if (!ttsReady || tts == null || !sessionUttId.equals(activeMainUtteranceId)) {
                            return;
                        }
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                            try {
                                tts.setAudioAttributes(new AudioAttributes.Builder()
                                    .setUsage(AudioAttributes.USAGE_ASSISTANT)
                                    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                                    .build());
                            } catch (Throwable ignored) {
                            }
                        }
                        if (!safeLangCode.isEmpty()) {
                            Locale targetLocale = Locale.forLanguageTag(safeLangCode);
                            int res = tts.setLanguage(targetLocale);
                            if (res == TextToSpeech.LANG_MISSING_DATA || res == TextToSpeech.LANG_NOT_SUPPORTED) {
                                int usRes = tts.setLanguage(Locale.US);
                                if (usRes == TextToSpeech.LANG_MISSING_DATA || usRes == TextToSpeech.LANG_NOT_SUPPORTED) {
                                    tts.setLanguage(Locale.getDefault());
                                }
                            }
                            selectBestMainVoiceForLocale(tts, targetLocale);
                        }
                        tts.setSpeechRate(safeRate);
                        tts.setPitch(safePitch);
                        Bundle params = new Bundle();
                        params.putInt(TextToSpeech.Engine.KEY_PARAM_STREAM, AudioManager.STREAM_MUSIC);
                        params.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, 1.0f);

                        for (int i = 0; i < chunks.size(); i++) {
                            String uttId = (i == chunks.size() - 1) ? sessionUttId : (sessionUttId + "#" + i);
                            int queueMode = (i == 0) ? TextToSpeech.QUEUE_FLUSH : TextToSpeech.QUEUE_ADD;
                            int speakRes = tts.speak(chunks.get(i), queueMode, params, uttId);
                            if (speakRes == TextToSpeech.ERROR) {
                                activeMainUtteranceId = "";
                                JarvisBackgroundService.isTtsSpeaking = false;
                                JarvisBackgroundService.isWakePromptSpeaking = false;
                                JarvisBackgroundService.allowBargeInStopDuringTts = false;
                                notifyServiceTtsState(false, false, false, "");
                                dispatchJsEvent("jarvis-native-tts", "{\\"state\\":\\"end\\"}");
                                return;
                            }
                        }
                    } catch (Throwable ignored) {
                        activeMainUtteranceId = "";
                        JarvisBackgroundService.isTtsSpeaking = false;
                        JarvisBackgroundService.isWakePromptSpeaking = false;
                        JarvisBackgroundService.allowBargeInStopDuringTts = false;
                        notifyServiceTtsState(false, false, false, "");
                        dispatchJsEvent("jarvis-native-tts", "{\\"state\\":\\"end\\"}");
                    }
                });
                return true;
            } catch (Exception ignored) {
                activeMainUtteranceId = "";
                JarvisBackgroundService.isTtsSpeaking = false;
                JarvisBackgroundService.isWakePromptSpeaking = false;
                JarvisBackgroundService.allowBargeInStopDuringTts = false;
                return false;
            }
        }

        @JavascriptInterface
        public boolean speakNativeHindi(String text, float rate, float pitch) {
            return speakNativeText(text, "hi-IN", rate, pitch);
        }

        @JavascriptInterface
        public boolean stopNativeSpeaking() {
            return cancelAllTasks();
        }

        @JavascriptInterface
        public boolean cancelAllTasks() {
            activeMainUtteranceId = "";
            JarvisBackgroundService.isTtsSpeaking = false;
            JarvisBackgroundService.isWakePromptSpeaking = false;
            JarvisBackgroundService.lastTtsEndMs = System.currentTimeMillis();
            JarvisBackgroundService.allowBargeInStopDuringTts = false;
            JarvisBackgroundService.lastSpokenTextLower = "";
            JarvisAccessibilityService.cancelPendingActions();
            try {
                Intent stopServiceIntent = new Intent(MainActivity.this, JarvisBackgroundService.class);
                stopServiceIntent.setAction(JarvisBackgroundService.ACTION_STOP_SPEAKING);
                stopServiceIntent.putExtra(JarvisBackgroundService.EXTRA_FROM_UI, true);
                startService(stopServiceIntent);
            } catch (Exception ignored) {
            }
            if (tts != null) {
                try {
                    tts.stop();
                    dispatchJsEvent("jarvis-native-tts", "{\\"state\\":\\"end\\"}");
                    return true;
                } catch (Exception ignored) {
                }
            }
            return false;
        }

        @JavascriptInterface
        public boolean enrollOwnerVoice() {
            return enrollOwnerVoiceTone("normal");
        }

        @JavascriptInterface
        public boolean enrollOwnerVoiceTone(String toneLabel) {
            if (ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                runOnUiThread(MainActivity.this::requestJarvisPermissions);
                return false;
            }
            JarvisVoiceAuth.enrollOwnerVoiceToneAsync(
                MainActivity.this,
                toneLabel,
                (status, message) -> {
                    String payload = "{\\"status\\":" + JSONObject.quote(status) + ",\\"message\\":" + JSONObject.quote(message) + "}";
                    dispatchJsEvent("jarvis-owner-voice", payload);
                },
                (level, phase) -> {
                    String lvlPayload = "{\\"level\\":" + level + ",\\"phase\\":" + JSONObject.quote(phase) + "}";
                    dispatchJsEvent("jarvis-voice-level", lvlPayload);
                }
            );
            return true;
        }

        @JavascriptInterface
        public boolean importOwnerVoiceFromMedia() {
            try {
                runOnUiThread(() -> {
                    try {
                        Intent pickIntent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                        pickIntent.addCategory(Intent.CATEGORY_OPENABLE);
                        pickIntent.setType("*/*");
                        pickIntent.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"video/*", "audio/*"});
                        pickIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
                        startActivityForResult(pickIntent, REQUEST_PICK_OWNER_MEDIA);
                    } catch (Exception e) {
                        dispatchJsEvent("jarvis-owner-voice", "{\\"status\\":\\"failed\\",\\"message\\":\\"Could not open video/audio file picker on this device.\\"}");
                    }
                });
                return true;
            } catch (Exception ignored) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean setOwnerVoiceLockEnabled(boolean enabled) {
            return JarvisVoiceAuth.setOwnerLockEnabled(MainActivity.this, enabled);
        }

        @JavascriptInterface
        public boolean setOwnerCommandShieldEnabled(boolean enabled) {
            return JarvisVoiceAuth.setOwnerCommandShieldEnabled(MainActivity.this, enabled);
        }

        @JavascriptInterface
        public boolean setPreferredMusicApp(String appId) {
            JarvisCommandHelper.setPreferredMusicApp(MainActivity.this, appId);
            return true;
        }

        @JavascriptInterface
        public String getPreferredMusicApp() {
            return JarvisCommandHelper.getPreferredMusicApp(MainActivity.this);
        }

        @JavascriptInterface
        public boolean openMusicAppToConnect(String appId) {
            return JarvisCommandHelper.openMusicAppToConnect(MainActivity.this, appId);
        }

        @JavascriptInterface
        public String checkMusicAppReady(String appId) {
            return JarvisCommandHelper.checkMusicAppReady(MainActivity.this, appId);
        }

        @JavascriptInterface
        public boolean clearOwnerVoiceProfile() {
            return JarvisVoiceAuth.clearOwnerProfile(MainActivity.this);
        }

        @JavascriptInterface
        public String answerIncomingCall() {
            return answerIncomingCall("");
        }

        @JavascriptInterface
        public String answerIncomingCall(String spokenReason) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                    && ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.ANSWER_PHONE_CALLS) != PackageManager.PERMISSION_GRANTED) {
                runOnUiThread(MainActivity.this::requestJarvisPermissions);
                return "needs_answer_permission";
            }
            String res = JarvisCommandHelper.answerIncomingCall(MainActivity.this, true);
            if (spokenReason != null && !spokenReason.trim().isEmpty()
                    && (res.startsWith("ok") || res.startsWith("armed_accessibility"))) {
                final String msg = spokenReason.trim();
                new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(() -> {
                    JarvisCommandHelper.enableSpeakerForCall(MainActivity.this, true);
                    if (ttsReady && tts != null) {
                        try {
                            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                                tts.setAudioAttributes(new AudioAttributes.Builder()
                                    .setUsage(AudioAttributes.USAGE_MEDIA)
                                    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                                    .build());
                            }
                            Locale callLoc = new Locale("hi", "IN");
                            tts.setLanguage(callLoc);
                            selectBestMainVoiceForLocale(tts, callLoc);
                            tts.setSpeechRate(0.90f);
                            tts.setPitch(1.0f);
                            Bundle callParams = new Bundle();
                            callParams.putInt(TextToSpeech.Engine.KEY_PARAM_STREAM, AudioManager.STREAM_MUSIC);
                            callParams.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, 1.0f);
                            JarvisBackgroundService.isTtsSpeaking = true;
                            notifyServiceTtsState(true, false, false, msg);
                            tts.speak(msg, TextToSpeech.QUEUE_FLUSH, callParams, "jarvis-call-reason-" + System.currentTimeMillis());
                        } catch (Throwable ignored) {
                        }
                    }
                }, 1350L);
            }
            return res;
        }

        @JavascriptInterface
        public String endActivePhoneCall() {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                    && ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.ANSWER_PHONE_CALLS) != PackageManager.PERMISSION_GRANTED) {
                runOnUiThread(MainActivity.this::requestJarvisPermissions);
                return "needs_answer_permission";
            }
            return JarvisCommandHelper.endActivePhoneCall(MainActivity.this);
        }

        @JavascriptInterface
        public boolean setBusyCallAutoMode(boolean enabled, String reason) {
            return JarvisCommandHelper.setBusyCallAutoMode(MainActivity.this, enabled, reason);
        }

        @JavascriptInterface
        public boolean saveDeviceLockPin(String pin) {
            return JarvisCommandHelper.saveDeviceLockPin(MainActivity.this, pin);
        }

        @JavascriptInterface
        public boolean hasDeviceLockPin() {
            return JarvisCommandHelper.hasDeviceLockPin(MainActivity.this);
        }

        @JavascriptInterface
        public boolean testOwnerVoiceMatch() {
            if (ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                runOnUiThread(MainActivity.this::requestJarvisPermissions);
                return false;
            }
            dispatchJsEvent("jarvis-owner-voice", "{\\"status\\":\\"listening\\",\\"message\\":\\"Listening... Speak normally to test Owner Voice Match...\\"}");
            JarvisVoiceAuth.verifyOwnerVoiceAsync(
                MainActivity.this,
                (matched, score, reason) -> {
                    int pct = (int) Math.round(Math.max(0.0, Math.min(100.0, score * 100.0)));
                    String status = matched ? "matched" : "mismatch";
                    String msg;
                    if ("no_profile".equals(reason)) {
                        msg = "No owner voice enrolled yet. Complete Voice Match first.";
                        status = "error";
                    } else if ("no_speech".equals(reason)) {
                        msg = "Could not hear speech in time. Tap Test and speak clearly.";
                        status = "error";
                    } else if (matched) {
                        msg = "Owner voice matched (" + pct + "%). Boss Adnan verified!";
                        speakNativeText("Owner voice matched. Welcome, Sir.", "en-IN", 1.04f, 1.02f);
                    } else {
                        msg = "Owner voice did not match (" + pct + "%). Access restricted.";
                        speakNativeText("Owner voice did not match.", "en-IN", 1.02f, 1.02f);
                    }
                    String payload = "{\\"status\\":" + JSONObject.quote(status) + ",\\"score\\":" + pct + ",\\"message\\":" + JSONObject.quote(msg) + "}";
                    dispatchJsEvent("jarvis-owner-voice", payload);
                },
                (level, phase) -> {
                    String lvlPayload = "{\\"level\\":" + level + ",\\"phase\\":" + JSONObject.quote(phase) + "}";
                    dispatchJsEvent("jarvis-voice-level", lvlPayload);
                }
            );
            return true;
        }

        @JavascriptInterface
        public String lockPhoneScreen() {
            String quickRes = JarvisCommandHelper.lockPhoneScreen(MainActivity.this);
            if ("needs_owner_voice_auth".equals(quickRes)) {
                speakNativeText("Speak clearly to confirm owner voice lock.", "en-IN", 1.05f, 1.02f);
                new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(() -> {
                    JarvisCommandHelper.lockPhoneScreenAsync(MainActivity.this, lockStatus -> {
                        boolean ok = lockStatus != null && lockStatus.startsWith("ok:");
                        String payload = "{\\"action\\":\\"lock\\",\\"ok\\":" + ok + ",\\"status\\":" + JSONObject.quote(lockStatus != null ? lockStatus : "error") + "}";
                        dispatchJsEvent("jarvis-voice-lock-result", payload);
                        if (ok) {
                            speakNativeText("Owner verified. Locking phone screen.", "en-IN", 1.05f, 1.02f);
                        } else if (lockStatus != null && lockStatus.startsWith("owner_mismatch")) {
                            speakNativeText("Owner voice did not match. Phone remains unlocked.", "en-IN", 1.03f, 1.02f);
                        }
                    });
                }, 1150L);
            }
            return quickRes;
        }

        @JavascriptInterface
        public String unlockPhoneScreen() {
            String quickRes = JarvisCommandHelper.unlockPhoneScreen(MainActivity.this);
            if ("needs_owner_voice_auth".equals(quickRes)) {
                speakNativeText("Speak clearly to verify owner voice.", "en-IN", 1.05f, 1.02f);
                new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(() -> {
                    JarvisCommandHelper.unlockPhoneScreenAsync(MainActivity.this, unlockStatus -> {
                        boolean ok = unlockStatus != null && unlockStatus.startsWith("ok:");
                        String payload = "{\\"action\\":\\"unlock\\",\\"ok\\":" + ok + ",\\"status\\":" + JSONObject.quote(unlockStatus != null ? unlockStatus : "error") + "}";
                        dispatchJsEvent("jarvis-voice-lock-result", payload);
                        if (ok) {
                            speakNativeText("Owner verified. Unlocking phone.", "en-IN", 1.05f, 1.02f);
                        } else if (unlockStatus != null && unlockStatus.startsWith("owner_mismatch")) {
                            speakNativeText("Owner voice did not match. Phone remains locked.", "en-IN", 1.03f, 1.02f);
                        }
                    });
                }, 1150L);
            }
            return quickRes;
        }

        @JavascriptInterface
        public String saveOwnerFacePhoto(String dataUrl) {
            return JarvisFaceAuth.saveOwnerFaceBase64(MainActivity.this, dataUrl);
        }

        @JavascriptInterface
        public String verifyOwnerFacePhoto(String dataUrl) {
            return JarvisFaceAuth.verifyFaceBase64(MainActivity.this, dataUrl);
        }

        @JavascriptInterface
        public boolean clearOwnerFacePhoto() {
            return JarvisFaceAuth.clearOwnerFace(MainActivity.this);
        }

        @JavascriptInterface
        public boolean setFaceWakeUnlockEnabled(boolean enabled) {
            return JarvisFaceAuth.setFaceWakeUnlockEnabled(MainActivity.this, enabled);
        }

        @JavascriptInterface
        public boolean saveUserName(String name) {
            return JarvisCommandHelper.saveUserName(MainActivity.this, name);
        }

        @JavascriptInterface
        public String getUserName() {
            return JarvisCommandHelper.getUserName(MainActivity.this);
        }

        @JavascriptInterface
        public boolean saveOwnerProfileJson(String json) {
            return JarvisCommandHelper.saveOwnerProfileJson(MainActivity.this, json);
        }

        @JavascriptInterface
        public String getOwnerProfileJson() {
            return JarvisCommandHelper.getOwnerProfileJson(MainActivity.this);
        }

        @JavascriptInterface
        public String performUiControl(String action, String target, String inputText) {
            return JarvisCommandHelper.performUiControl(MainActivity.this, action, target, inputText);
        }

        @JavascriptInterface
        public String openDownloadFlow(String query, String url, boolean autoTapDownload) {
            return JarvisCommandHelper.openDownloadFlow(MainActivity.this, query, url, autoTapDownload);
        }

        @JavascriptInterface
        public String setTimer(int seconds, String label) {
            return JarvisCommandHelper.setTimer(MainActivity.this, seconds, label);
        }

        @JavascriptInterface
        public String setAlarm(int hour, int minute, String label) {
            return JarvisCommandHelper.setAlarm(MainActivity.this, hour, minute, label);
        }

        @JavascriptInterface
        public String getScreenText() {
            return JarvisCommandHelper.getCurrentScreenText(MainActivity.this);
        }

        @JavascriptInterface
        public String takeCameraPhoto(boolean useFrontCamera) {
            return JarvisCommandHelper.openCameraAndCapture(MainActivity.this, useFrontCamera);
        }

        @JavascriptInterface
        public boolean hasNotificationListenerPermission() {
            return JarvisNotificationListenerService.isPermissionGranted(MainActivity.this);
        }

        @JavascriptInterface
        public boolean requestNotificationListenerPermission() {
            return JarvisCommandHelper.openNotificationListenerSettings(MainActivity.this);
        }

        @JavascriptInterface
        public String getRecentNotifications() {
            return JarvisNotificationListenerService.getRecentNotificationsJson();
        }

        @JavascriptInterface
        public void clearRecentNotifications() {
            JarvisNotificationListenerService.clearNotifications();
        }

        @JavascriptInterface
        public boolean setAutoReadNotifications(boolean enabled) {
            return JarvisCommandHelper.setAutoReadNotifications(MainActivity.this, enabled);
        }

        @JavascriptInterface
        public boolean setAutoHangupBusyCall(boolean enabled) {
            return JarvisCommandHelper.setAutoHangupAfterBusyCall(MainActivity.this, enabled);
        }

        @JavascriptInterface
        public boolean setAutoWhatsAppAfterBusyCall(boolean enabled) {
            return JarvisCommandHelper.setAutoWhatsAppAfterBusyCall(MainActivity.this, enabled);
        }

        @JavascriptInterface
        public boolean setBusyCallWhatsAppMessage(String message) {
            return JarvisCommandHelper.setBusyCallWhatsAppMessage(MainActivity.this, message);
        }

        @JavascriptInterface
        public boolean setProactiveCoachConfig(boolean enabled, int breakMinutes, String message, String suggestionsJson) {
            return JarvisCommandHelper.setProactiveCoachConfig(MainActivity.this, enabled, breakMinutes, message, suggestionsJson);
        }

        @JavascriptInterface
        public boolean testProactiveCoachNow() {
            try {
                Intent svc = new Intent(MainActivity.this, JarvisBackgroundService.class);
                svc.setAction(JarvisBackgroundService.ACTION_TEST_PROACTIVE_COACH);
                startService(svc);
                return true;
            } catch (Exception ignored) {
                return false;
            }
        }

        @JavascriptInterface
        public String scheduleJarvisReminder(String text, long triggerAtMs, boolean daily) {
            return JarvisCommandHelper.scheduleReminder(MainActivity.this, text, triggerAtMs, daily);
        }

        @JavascriptInterface
        public String getScheduledRemindersJson() {
            return JarvisCommandHelper.getScheduledRemindersJson(MainActivity.this);
        }

        @JavascriptInterface
        public boolean deleteScheduledReminder(String reminderId) {
            return JarvisCommandHelper.deleteScheduledReminder(MainActivity.this, reminderId);
        }

        @JavascriptInterface
        public String consumeLaunchActionMode() {
            String mode = pendingLaunchActionMode;
            pendingLaunchActionMode = "";
            return mode != null ? mode : "";
        }

        @JavascriptInterface
        public boolean captureScreenSnapshot() {
            if (JarvisAccessibilityService.isEnabled(MainActivity.this) && Build.VERSION.SDK_INT >= 30) {
                JarvisAccessibilityService.captureScreenBitmapBase64((dataUrl, error) -> {
                    if (dataUrl != null && !dataUrl.isEmpty()) {
                        String screenTxt = JarvisCommandHelper.getCurrentScreenText(MainActivity.this);
                        String fgPkg = JarvisAccessibilityService.getCurrentForegroundPackage();
                        String payload = "{\\"ok\\":true,\\"dataUrl\\":" + JSONObject.quote(dataUrl)
                            + ",\\"screenText\\":" + JSONObject.quote(screenTxt)
                            + ",\\"foregroundPackage\\":" + JSONObject.quote(fgPkg) + "}";
                        dispatchJsEvent("jarvis-screen-snapshot", payload);
                    } else {
                        runOnUiThread(MainActivity.this::captureViaMediaProjectionAsync);
                    }
                });
                return true;
            }
            runOnUiThread(MainActivity.this::captureViaMediaProjectionAsync);
            return true;
        }

        @JavascriptInterface
        public boolean startLiveScreenShare(String statusLabel) {
            try {
                if (JarvisFloatingOrb.canAttachOverlay(MainActivity.this)) {
                    JarvisFloatingOrb.showLiveScreenPill(MainActivity.this, statusLabel);
                    return true;
                }
            } catch (Exception ignored) {
            }
            return false;
        }

        @JavascriptInterface
        public boolean stopLiveScreenShare() {
            try {
                JarvisFloatingOrb.hideLiveScreenPill();
                if (activeMediaProjection != null) {
                    try { activeMediaProjection.stop(); } catch (Exception ignored) {}
                    activeMediaProjection = null;
                }
                try {
                    stopService(new Intent(MainActivity.this, JarvisScreenShareService.class));
                } catch (Exception ignored) {
                }
                return true;
            } catch (Exception ignored) {
            }
            return false;
        }

        @JavascriptInterface
        public boolean requestPinJarvisWidget() {
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    AppWidgetManager awm = AppWidgetManager.getInstance(MainActivity.this);
                    if (awm != null && awm.isRequestPinAppWidgetSupported()) {
                        ComponentName provider = new ComponentName(MainActivity.this, JarvisWidgetProvider.class);
                        return awm.requestPinAppWidget(provider, null, null);
                    }
                }
            } catch (Exception ignored) {
            }
            return false;
        }
    }
}
`;
fs.writeFileSync(mainActivityPath, mainActivityCode);

// 5b. Generate JarvisScreenShareService.java for MediaProjection foreground service compliance
const screenShareSvcPath = path.join(javaDir, 'JarvisScreenShareService.java');
const screenShareSvcCode = `package com.jarvis.assistant;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import androidx.core.app.NotificationCompat;

public class JarvisScreenShareService extends Service {
    public static final String ACTION_START_PROJECTION = "com.jarvis.assistant.START_SCREEN_SHARE";
    private static final String CHANNEL_ID = "jarvis_screen_live_channel";
    private static final int NOTIF_ID = 2042;

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        ensureNotificationChannel();
        Intent launch = new Intent(this, MainActivity.class);
        launch.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        launch.putExtra(MainActivity.EXTRA_LAUNCH_MODE, "live_screen_ask");
        int piFlags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
            ? PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT
            : PendingIntent.FLAG_UPDATE_CURRENT;
        PendingIntent pi = PendingIntent.getActivity(this, 2042, launch, piFlags);

        Notification notif = new NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("J.A.R.V.I.S. Live Screen Share")
            .setContentText("Tap to ask anything about your screen")
            .setSmallIcon(android.R.drawable.ic_menu_view)
            .setContentIntent(pi)
            .setOngoing(true)
            .setSilent(true)
            .build();

        if (Build.VERSION.SDK_INT >= 29) {
            startForeground(NOTIF_ID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION);
        } else {
            startForeground(NOTIF_ID, notif);
        }
        return START_NOT_STICKY;
    }

    private void ensureNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = getSystemService(NotificationManager.class);
            if (nm != null && nm.getNotificationChannel(CHANNEL_ID) == null) {
                NotificationChannel ch = new NotificationChannel(CHANNEL_ID, "J.A.R.V.I.S. Live Screen", NotificationManager.IMPORTANCE_LOW);
                nm.createNotificationChannel(ch);
            }
        }
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
`;
fs.writeFileSync(screenShareSvcPath, screenShareSvcCode);

// 6. Generate JarvisWidgetProvider.java for Google-style Home Screen Widget (Ask J.A.R.V.I.S. + Mic + Camera Lens)
const widgetProviderPath = path.join(javaDir, 'JarvisWidgetProvider.java');
const widgetProviderCode = `package com.jarvis.assistant;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.widget.RemoteViews;

public class JarvisWidgetProvider extends AppWidgetProvider {
    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        if (context == null || appWidgetManager == null || appWidgetIds == null) return;
        int flags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
            ? PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            : PendingIntent.FLAG_UPDATE_CURRENT;

        for (int appWidgetId : appWidgetIds) {
            RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.jarvis_widget);

            Intent searchIntent = new Intent(context, MainActivity.class);
            searchIntent.setAction("com.jarvis.assistant.WIDGET_SEARCH");
            searchIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            searchIntent.putExtra(MainActivity.EXTRA_LAUNCH_MODE, "search");
            PendingIntent searchPending = PendingIntent.getActivity(context, 3100 + appWidgetId, searchIntent, flags);

            Intent voiceIntent = new Intent(context, MainActivity.class);
            voiceIntent.setAction("com.jarvis.assistant.WIDGET_VOICE");
            voiceIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            voiceIntent.putExtra(MainActivity.EXTRA_LAUNCH_MODE, "voice");
            PendingIntent voicePending = PendingIntent.getActivity(context, 4100 + appWidgetId, voiceIntent, flags);

            Intent lensIntent = new Intent(context, MainActivity.class);
            lensIntent.setAction("com.jarvis.assistant.WIDGET_LENS");
            lensIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            lensIntent.putExtra(MainActivity.EXTRA_LAUNCH_MODE, "lens");
            PendingIntent lensPending = PendingIntent.getActivity(context, 5100 + appWidgetId, lensIntent, flags);

            views.setOnClickPendingIntent(R.id.jarvis_widget_root, searchPending);
            views.setOnClickPendingIntent(R.id.jarvis_widget_brand_icon, searchPending);
            views.setOnClickPendingIntent(R.id.jarvis_widget_prompt, searchPending);
            views.setOnClickPendingIntent(R.id.jarvis_widget_search_btn, searchPending);
            views.setOnClickPendingIntent(R.id.jarvis_widget_mic_btn, voicePending);
            views.setOnClickPendingIntent(R.id.jarvis_widget_lens_btn, lensPending);

            appWidgetManager.updateAppWidget(appWidgetId, views);
        }
    }
}
`;
fs.writeFileSync(widgetProviderPath, widgetProviderCode);

console.log('Configured AndroidManifest.xml, JarvisBootReceiver.java, JarvisBackgroundService.java, JarvisWidgetProvider.java, icons, and MainActivity.java successfully.');
