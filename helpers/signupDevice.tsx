import { getOrderClientInfo, getOrderStore } from "./orderClientInfo";

/**
 * What a sign-up came from, saved in the signup event's props and shown to
 * admins by helpers/signupOriginQuery. App builds up to 5.8.1 send no platform
 * header when they sign in and are told from a browser by the User-Agent. The
 * app's Google sign-in finishes in the phone's browser, so its caller passes
 * viaApp, with the app's own details when it sent them (helpers/appSignInContext).
 */
export function signupDevice(request: Request, viaApp = false): Record<string, string | number | null> {
  try {
    const info = getOrderClientInfo(request);
    const appSource = /^(iOS|iPadOS)$/.test(info.clientOsName ?? "") ? "ios_app" : "android_app";
    const model = info.clientDeviceModel;
    const named = model && info.clientDeviceBrand && !model.toLowerCase().startsWith(info.clientDeviceBrand.toLowerCase())
      ? `${info.clientDeviceBrand} ${model}`
      : model ?? info.clientDeviceBrand;
    const browser = viaApp ? null : info.clientBrowser;
    const parts = [named, info.clientOs, browser, info.clientAppVersion && `app ${info.clientAppVersion}`];
    return {
      client: viaApp ? appSource : info.clientSource,
      deviceType: info.clientDeviceType,
      device: parts.filter(Boolean).join(", ") || null,
      storeId: getOrderStore(request).storeId,
    };
  } catch (error) {
    console.error("Could not read the sign-up device:", error);
    return {};
  }
}