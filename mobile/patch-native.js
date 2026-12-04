// Small fixes to the generated native projects (run after "cap add").
// - allow http:// sync servers on the shop Wi-Fi (Android cleartext, iOS ATS)
const fs = require('fs');
const path = require('path');
const which = process.argv[2];

if (which === 'android') {
  const f = path.join(__dirname, 'android', 'app', 'src', 'main', 'AndroidManifest.xml');
  let x = fs.readFileSync(f, 'utf8');
  if (!x.includes('usesCleartextTraffic')) x = x.replace('<application', '<application\n        android:usesCleartextTraffic="true"');
  fs.writeFileSync(f, x);
  console.log('Patched', f);
}
if (which === 'ios') {
  const f = path.join(__dirname, 'ios', 'App', 'App', 'Info.plist');
  let x = fs.readFileSync(f, 'utf8');
  if (!x.includes('NSAppTransportSecurity')) {
    x = x.replace(/<dict>/, `<dict>
\t<key>NSAppTransportSecurity</key>
\t<dict>
\t\t<key>NSAllowsArbitraryLoads</key>
\t\t<true/>
\t\t<key>NSAllowsLocalNetworking</key>
\t\t<true/>
\t</dict>
\t<key>NSLocalNetworkUsageDescription</key>
\t<string>Sync bills with the shop server on your Wi-Fi.</string>`);
  }
  fs.writeFileSync(f, x);
  console.log('Patched', f);
}
