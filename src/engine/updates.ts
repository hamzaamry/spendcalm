export type Latest = { version: string; apkUrl: string; news: string[] };

/** Is `latest` a higher x.y.z than `current`? Compared as numbers; anything else is never newer. */
export function isNewer(latest: string, current: string): boolean {
  const [a, b] = [latest, current].map((v) => /^(\d+)\.(\d+)\.(\d+)$/.exec(v)?.slice(1).map(Number));
  if (!a || !b) return false;
  const i = a.findIndex((n, j) => n !== b[j]);
  return i >= 0 && a[i] > b[i];
}

/** A GitHub release the app can install, or null: a draft, a prerelease, a tag that isn't vX.Y.Z, or no APK. */
export function parseLatest(json: any): Latest | null {
  const version = /^v(\d+\.\d+\.\d+)$/.exec(String(json?.tag_name))?.[1];
  if (!version || json.draft || json.prerelease || !Array.isArray(json.assets)) return null;
  const apkUrl = json.assets.find((a: any) => String(a?.name).endsWith('.apk'))?.browser_download_url;
  return typeof apkUrl === 'string' ? { version, apkUrl, news: whatsNew(String(json.body ?? '')) } : null;
}

const CHANGE = /^[-*] (?:feat|fix|improve|perf)(?:\([^)]*\))?!?: (.+)$/;
/** The first lines of the release notes a user cares about: "- feat(app): do this (#12)" becomes "Do this". */
function whatsNew(notes: string): string[] {
  const texts = notes
    .split('\n')
    .map((line) => CHANGE.exec(line.trim())?.[1].replace(/ \(#\d+\)$/, '') ?? '');
  return texts
    .filter(Boolean)
    .slice(0, 3)
    .map((x) => x[0].toUpperCase() + x.slice(1));
}

const DAY = 24 * 60 * 60 * 1000;
/** Once a day; also when it never succeeded (0) or the phone's clock was set back. */
export const isCheckDue = (last: number, now: number) => !last || last > now || now - last >= DAY;
