import { spawn } from "node:child_process";

const base = "http://127.0.0.1:8788";
const request = (url, options = {}) => fetch(url, { ...options, signal: AbortSignal.timeout(8000) });
const child = spawn("./node_modules/.bin/wrangler", ["dev", "--config", "wrangler.wolf-staging.toml", "--persist-to", ".wrangler/state-wolf-staging", "--ip", "127.0.0.1", "--port", "8788", "--log-level", "error"], { stdio: ["ignore", "pipe", "pipe"] });
let output = "";
child.stdout.on("data", (b) => { output += b.toString(); });
child.stderr.on("data", (b) => { output += b.toString(); });

async function waitForServer() {
  const until = Date.now() + 30000;
  while (Date.now() < until) {
    if (child.exitCode !== null) throw new Error("WOLF staging server exited early:\n" + output);
    try { const r = await request(base + "/"); if (r.status) return r; } catch {}
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  throw new Error("WOLF staging server did not start:\n" + output);
}
function assert(ok, message) { if (!ok) throw new Error(message + "\n" + output); }
const visible = (html) => html
  .replace(/<script\b[\s\S]*?<\/script>/gi, " ")
  .replace(/<style\b[\s\S]*?<\/style>/gi, " ")
  .replace(/<!--[\s\S]*?-->/g, " ")
  .replace(/<[^>]+>/g, " ");
const legacyUiBrand = /(?:ZEUS Panel|Install ZEUS Panel|زئوس|@ZEUS_PANEL_BOT|Zeus-Telegram-Proxy|Zeus-TG-Proxy|Zeus-Deployer-Token|Powered by Zeus Panel|github\.com\/panel-zeus\/Z-E-U-S)/i;
const FIXED_PASSWORD = "ADMIN_tanel9990";

try {
  const root = await waitForServer();
  const rootText = await root.text();
  assert(root.status === 200, "GET / must return HTTP 200; got " + root.status + " " + rootText.slice(0, 300));
  assert(/رمز|ورود|password|setup/i.test(rootText), "Login screen must render");
  assert(visible(rootText).includes("MASTER YOUSEF WOLF") && !/ZEUS|زئوس/i.test(visible(rootText)), "Login screen must show only WOLF brand");
  assert(rootText.includes('id="wolf-self-hosted-theme"'), "Login screen must include the WOLF visual theme");

  const setup = await request(base + "/api/setup-password", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ password: "WolfStagePass_2026!" })
  });
  assert(setup.status === 400, "Setup must be rejected because the permanent password exists; got " + setup.status + " " + (await setup.text()));

  const badLogin = await request(base + "/api/login", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ password: "incorrect-password" })
  });
  assert(badLogin.status === 401, "Wrong password must return HTTP 401; got " + badLogin.status);

  const goodLogin = await request(base + "/api/login", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ password: FIXED_PASSWORD })
  });
  assert(goodLogin.status === 200 && goodLogin.headers.get("set-cookie")?.includes("panel_session="), "Permanent admin password must create a session");
  const authCookie = goodLogin.headers.get("set-cookie")?.split(";")[0];

  const panel = await request(base + "/panel", { headers: { cookie: authCookie } });
  const panelText = await panel.text();
  assert(panel.status === 200 && panelText.length > 1000, "Authenticated panel must return HTTP 200; got " + panel.status);
  assert(visible(panelText).includes("MASTER YOUSEF WOLF") && !/ZEUS|زئوس/i.test(visible(panelText)), "Visible panel must show only WOLF brand");
  assert(!legacyUiBrand.test(panelText.replace(/<!--[\\s\\S]*?-->/g, " ")), "No legacy brand may remain in panel UI/attributes/scripts");
  assert(panelText.includes('name="apple-mobile-web-app-title" content="MASTER YOUSEF WOLF"'), "Mobile title must use WOLF identity");
  assert(panelText.includes("https://github.com/PompNetMohammadOfficial/-MASTER-YOUSEF-WOLF"), "Panel GitHub links must point to the WOLF repository");
  assert(!panelText.includes("github.com/panel-zeus/Z-E-U-S"), "Panel must not link to the old repository");
  assert(!panelText.includes("copyScannerCode(") && !panelText.includes("curl -sL"), "Unverified remote shell commands must not be exposed");
  assert(panelText.includes("اسکن شبکه — MASTER YOUSEF WOLF"), "Scanner modal must show the safe WOLF notice");
  assert(panelText.includes('id="wolf-self-hosted-theme"'), "Panel must include the WOLF visual theme");

  const manifest = await (await request(base + "/manifest.json")).json();
  assert(manifest.name === "MASTER YOUSEF WOLF" && manifest.short_name === "MASTER WOLF", "PWA manifest must use WOLF identity");
  const iconResponse = await request(base + "/icon.svg");
  assert(iconResponse.status === 200 && (await iconResponse.text()).includes("MASTER YOUSEF WOLF"), "PWA icon must use the WOLF logo");
  const swResponse = await request(base + "/sw.js");
  const swText = await swResponse.text();
  assert(swResponse.ok && swText.includes("master-yousef-wolf-pwa-cache-v1") && !swText.includes("zeus-pwa-cache-v1"), "PWA service worker cache must use WOLF version");

  const userList = await request(base + "/api/users", { headers: { cookie: authCookie } });
  assert(userList.status === 200 && Array.isArray((await userList.json()).users), "Authenticated user list must return a users array");

  const createUser = await request(base + "/api/users", {
    method: "POST", headers: { "content-type": "application/json", cookie: authCookie },
    body: JSON.stringify({ username: "wolf_ci_test", limit_gb: 1, expiry_days: 30, ips: "127.0.0.1", tls: "on", port: "443", connection_type: "vless", auto_rotate_ip: 0 })
  });
  const createBody = await createUser.json();
  assert(createUser.status === 200 && createBody.success === true && createBody.user?.uuid, "User creation must persist a UUID; got " + JSON.stringify(createBody));
  const persisted = await (await request(base + "/api/users", { headers: { cookie: authCookie } })).json();
  assert(persisted.users?.some((u) => u.username === "wolf_ci_test"), "Created user must appear in D1 user list");

  const subscription = await request(base + "/sub/wolf_ci_test");
  const subText = await subscription.text();
  const decoded = Buffer.from(subText, "base64").toString("utf8");
  assert(subscription.status === 200 && decoded.includes("vless://"), "Subscription must return VLESS; got " + subscription.status + " " + subText.slice(0, 160));
  assert(decoded.includes("MASTER%20YOUSEF%20WOLF") || decoded.includes("MASTER YOUSEF WOLF"), "Subscription must use WOLF identity");
  assert(!decoded.includes("ZEUS |") && !decoded.includes("@ZEUS_PANEL_BOT"), "Subscription must not expose legacy branding");
  const profileTitle = (subscription.headers.get("Profile-Title") || "").replace(/^base64:/, "");
  assert(Buffer.from(profileTitle, "base64").toString("utf8") === "MASTER YOUSEF WOLF", "Profile title must decode to WOLF");

  const feed = await request(base + "/feed/wolf_ci_test");
  const feedDecoded = Buffer.from(await feed.text(), "base64").toString("utf8");
  assert(feed.status === 200 && feedDecoded.includes("vless://"), "/feed must return VLESS content");
  assert(feedDecoded.includes("MASTER%20YOUSEF%20WOLF") || feedDecoded.includes("MASTER YOUSEF WOLF"), "/feed must carry WOLF branding");
  assert(!feedDecoded.includes("@ZEUS_PANEL_BOT") && !feedDecoded.includes("ZEUS%20%7C%20"), "/feed must not expose legacy labels");

  const statusResponse = await request(base + "/status/wolf_ci_test");
  const statusText = await statusResponse.text();
  assert(statusResponse.status === 200 && visible(statusText).includes("MASTER YOUSEF WOLF") && !/ZEUS|زئوس/i.test(visible(statusText)), "Public status page must show only WOLF brand");

  const yamlResponse = await request(base + "/yaml/wolf_ci_test");
  const yamlText = await yamlResponse.text();
  assert(yamlResponse.status === 200 && yamlText.includes("MASTER YOUSEF WOLF") && !yamlText.includes("@ZEUS_PANEL_BOT"), "Clash YAML must use WOLF identity");

  const updateUser = await request(base + "/api/users/wolf_ci_test", {
    method: "PUT", headers: { "content-type": "application/json", cookie: authCookie },
    body: JSON.stringify({ limit_gb: 2, expiry_days: 45, ips: "127.0.0.1", tls: "on", port: "443", connection_type: "vless" })
  });
  assert(updateUser.status === 200 && (await updateUser.json()).success === true, "User update must persist through D1");

  const deleteUser = await request(base + "/api/users/wolf_ci_test", { method: "DELETE", headers: { cookie: authCookie } });
  assert(deleteUser.status === 200 && (await deleteUser.json()).success === true, "Disposable test user must be removable");

  const missingSub = await request(base + "/sub/no-such-user");
  assert(missingSub.status === 404, "Unknown subscription user must return HTTP 404; got " + missingSub.status);

  const logout = await request(base + "/api/logout", { method: "POST" });
  assert(logout.status === 200 && /Expires=Thu, 01 Jan 1970/i.test(logout.headers.get("set-cookie") || ""), "Logout must clear session cookie");

  console.log("PASS: WOLF local D1 runtime, permanent password, login, panel and public branding, PWA, D1 user lifecycle, /feed VLESS, Clash YAML and logout.");
} finally {
  child.kill("SIGTERM");
}
