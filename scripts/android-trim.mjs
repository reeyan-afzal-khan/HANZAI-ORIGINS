/* android-trim.mjs — after `npx cap sync android`, takes the Test tab's library
 * back out of the Android build.
 *
 * Capacitor copies all of web/ into the app, and web/data/tests/ is 1.4 GB,
 * nearly all of it recordings: it would be nearly the whole APK. Inside the
 * Android shell the Test tab reads data/tests/ from the published site instead
 * (js/test.js), so the copy is not needed. `npm run android:sync` runs this.
 */
import { existsSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";

const tests = fileURLToPath(new URL("../android/app/src/main/assets/public/data/tests/", import.meta.url));
if(existsSync(tests)){
  rmSync(tests, {recursive: true, force: true});
  console.log("Took data/tests/ out of the Android assets: the app reads the mock tests from the published site.");
}
