// Run after `npx cap add android` / `npx cap add ios`.
// Teaches the phone apps to answer links that start with com.zekimo.app:// — that is how
// "Continue with Google / Apple" and the email sign-in link get back into the app.
// Safe to run more than once.
import fs from 'node:fs';

const SCHEME = JSON.parse(fs.readFileSync('capacitor.config.json', 'utf8')).appId;

const manifest = 'android/app/src/main/AndroidManifest.xml';
if (fs.existsSync(manifest)) {
  let xml = fs.readFileSync(manifest, 'utf8');
  if (!xml.includes(`android:scheme="${SCHEME}"`)) {
    const filter = `
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="${SCHEME}" />
            </intent-filter>
        </activity>`;
    if (!xml.includes('</activity>')) throw new Error('AndroidManifest.xml: no <activity> found');
    xml = xml.replace('</activity>', filter.trimStart().replace(/^/, '    '));
    fs.writeFileSync(manifest, xml);
    console.log('Android: sign-in link added');
  } else console.log('Android: sign-in link already there');
}

const plist = 'ios/App/App/Info.plist';
if (fs.existsSync(plist)) {
  let xml = fs.readFileSync(plist, 'utf8');
  if (!xml.includes(`<string>${SCHEME}</string>`)) {
    const types = `	<key>CFBundleURLTypes</key>
	<array>
		<dict>
			<key>CFBundleURLName</key>
			<string>${SCHEME}.auth</string>
			<key>CFBundleURLSchemes</key>
			<array>
				<string>${SCHEME}</string>
			</array>
		</dict>
	</array>
</dict>
</plist>`;
    const end = xml.lastIndexOf('</dict>');
    if (end < 0) throw new Error('Info.plist: unexpected format');
    xml = xml.slice(0, end) + types + '\n';
    fs.writeFileSync(plist, xml);
    console.log('iOS: sign-in link added');
  } else console.log('iOS: sign-in link already there');
}
