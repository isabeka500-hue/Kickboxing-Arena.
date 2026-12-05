// Run after `npx cap add android`. Applies: landscape lock, full-screen immersive mode, vibration permission.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const manifestPath = join('android', 'app', 'src', 'main', 'AndroidManifest.xml');
if (!existsSync(manifestPath)) { console.error('Run "npx cap add android" first.'); process.exit(1); }

let m = readFileSync(manifestPath, 'utf8');
if (!m.includes('screenOrientation')) m = m.replace('<activity', '<activity\n            android:screenOrientation="sensorLandscape"\n            android:hardwareAccelerated="true"');
if (!m.includes('android.permission.VIBRATE')) m = m.replace('</manifest>', '    <uses-permission android:name="android.permission.VIBRATE" />\n</manifest>');
writeFileSync(manifestPath, m);

const dir = join('android', 'app', 'src', 'main', 'java', 'com', 'kickboxing', 'arena');
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, 'MainActivity.java'), `package com.kickboxing.arena;

import android.os.Bundle;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
  @Override public void onCreate(Bundle savedInstanceState) { super.onCreate(savedInstanceState); immersive(); }
  @Override public void onWindowFocusChanged(boolean hasFocus) { super.onWindowFocusChanged(hasFocus); if (hasFocus) immersive(); }
  private void immersive() {
    WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
    WindowInsetsControllerCompat c = new WindowInsetsControllerCompat(getWindow(), getWindow().getDecorView());
    c.hide(WindowInsetsCompat.Type.systemBars());
    c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
  }
}
`);
console.log('Android project patched: landscape, immersive full screen, vibration.');
