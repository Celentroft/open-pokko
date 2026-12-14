import { api } from "@/lib/client";
import { t } from "@/lib/i18n";

// Notifications de cet appareil, côté navigateur.
// on / off ; blocked : refusées dans le navigateur ; insecure : il faut HTTPS ; install : sur iPhone, seulement depuis l'écran d'accueil.
export type PushState = "on" | "off" | "blocked" | "insecure" | "install" | "unsupported";

const bytes = (key: string) => Uint8Array.from(atob(key.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const current = async () => (await navigator.serviceWorker.getRegistration("/"))?.pushManager.getSubscription() ?? null;

// Ce qui désigne cet appareil auprès du serveur, s'il reçoit des notifications.
export const pushEndpoint = async () => ("serviceWorker" in navigator ? (await current().catch(() => null))?.endpoint : undefined);

export async function pushState(): Promise<PushState> {
  if (!window.isSecureContext) return "insecure";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || typeof Notification === "undefined") return /iPhone|iPad/.test(navigator.userAgent) ? "install" : "unsupported";
  if (Notification.permission === "denied") return "blocked";
  const subscription = await current();
  // Le serveur peut l'avoir oublié, ou l'appareil servir à un autre compte.
  return subscription && (await api("push", "PUT", { endpoint: subscription.endpoint })).known ? "on" : "off";
}

// À appeler sur un clic : les navigateurs refusent sinon.
export async function enablePush() {
  if ((await Notification.requestPermission()) !== "granted") throw new Error(t("Le navigateur a refusé les notifications."));
  await navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" });
  const { pushManager } = await navigator.serviceWorker.ready;
  const key = bytes((await api("push")).key);
  // Un ancien abonnement, fait avec une autre clé, bloquerait le nouveau.
  await (await pushManager.getSubscription())?.unsubscribe();
  const subscription = await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }).catch(() => {
    throw new Error(t("Ce navigateur n’a pas pu s’abonner aux notifications."));
  });
  await api("push", "POST", { subscription: subscription.toJSON() });
}

export async function disablePush() {
  const subscription = await current();
  if (!subscription) return;
  await api("push", "DELETE", { endpoint: subscription.endpoint });
  await subscription.unsubscribe();
}
