const OWN_DEVICE_KEY = "own-device";

const LINK_NAMES: ReadonlyMap<string, string> = new Map([
  ["https://github.com/gpu004/tyler-swift-concert", "github"],
  ["https://github.com/gpu004", "github profile"],
]);

const isOwnDevice = (): boolean => {
  const url = new URL(window.location.href);
  const me = url.searchParams.get("me");

  try {
    if (me !== null) {
      url.searchParams.delete("me");
      window.history.replaceState(window.history.state, "", url);

      if (me === "off") {
        localStorage.removeItem(OWN_DEVICE_KEY);
      } else {
        localStorage.setItem(OWN_DEVICE_KEY, "true");
      }

      window.alert(
        me === "off"
          ? "Visits from this browser are counted again."
          : "Visits from this browser are no longer counted.",
      );
    }

    return localStorage.getItem(OWN_DEVICE_KEY) !== null;
  } catch {
    return false;
  }
};

const loadPostHog = async () => {
  const isExcluded = isOwnDevice();
  const token = import.meta.env.VITE_POSTHOG_PROJECT_TOKEN;
  const host = import.meta.env.VITE_POSTHOG_HOST;

  if (!import.meta.env.PROD || !token || !host || isExcluded) {
    return null;
  }

  try {
    const { default: posthog } = await import("posthog-js/dist/module.no-external");

    posthog.init(token, {
      api_host: host,
      capture_pageview: "history_change",
      capture_pageleave: false,
      autocapture: false,
      disable_session_recording: true,
      disable_surveys: true,
      advanced_disable_flags: true,
      person_profiles: "never",
      persistence: "localStorage",
    });

    return posthog;
  } catch {
    return null;
  }
};

const nameOf = ({ href, protocol, origin, hostname }: HTMLAnchorElement): string | null => {
  if (protocol === "mailto:") {
    return "email";
  }

  const isOutbound = protocol.startsWith("http") && origin !== window.location.origin;

  return isOutbound ? (LINK_NAMES.get(href) ?? hostname) : null;
};

export const startPostHog = (): void => {
  const client = loadPostHog();

  const trackLink = ({ target, button }: MouseEvent): void => {
    const anchor = target instanceof Element ? target.closest<HTMLAnchorElement>("a[href]") : null;
    const link = anchor === null || button === 2 ? null : nameOf(anchor);

    if (link !== null) {
      void client.then((posthog) => posthog?.capture("link_opened", { link }));
    }
  };

  document.addEventListener("click", trackLink);
  document.addEventListener("auxclick", trackLink);
};
