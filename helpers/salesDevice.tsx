import { getOrderClientInfo } from "./orderClientInfo";

type Device = {
  clientDeviceType: string | null;
  clientDeviceBrand: string | null;
  clientDeviceModel: string | null;
  clientOs: string | null;
  clientBrowser: string | null;
  clientAppVersion: string | null;
};

export function describeDevice(info: Device, source: string) {
  const parts = [info.clientDeviceType, info.clientDeviceBrand, info.clientDeviceModel,
    info.clientOs, info.clientBrowser, info.clientAppVersion && "App " + info.clientAppVersion]
    .filter((v): v is string => !!v && v.toLowerCase() !== "unknown");
  return parts.length ? [...new Set(parts)].join(" · ") + " (" + source + ")" : null;
}

export function salesDevice(request: Request, source: string) {
  try {
    return describeDevice(getOrderClientInfo(request), source);
  } catch {
    return null;
  }
}