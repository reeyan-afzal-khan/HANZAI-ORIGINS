/* android-trim.mjs — after `npx cap sync android`, takes the Test tab's library
 * back out of the Android build.
 *
 * Capacitor copies all of release/web/ into the app, and tests/ is 1.3 GB of
 * recordings: it would be nearly the whole APK. Inside the Android shell the
 * Test tab reads tests/ from the published site instead (js/test.js), so the
 * copy is not needed. `npm run android:sync` runs this for you.
 */
import { existsSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";

const tests = fileURLToPath(new URL("../release/android/app/src/main/assets/public/tests/", import.meta.url));
if(existsSync(tests)){
  rmSync(tests, {recursive: true, force: true});
  console.log("Took tests/ out of the Android assets: the app reads the mock tests from the published site.");
}
