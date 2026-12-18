// Demo data only: generic app commands and the world's regions.

export type Command = { id: string; label: string; hint: string; icon: string };

// Icon paths from Lucide (https://lucide.dev, ISC license).
const I = {
  home: "M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8|M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z",
  inbox: "M22 12h-6l-2 3h-4l-2-3H2|M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z",
  file: "M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z|M14 2v4a2 2 0 0 0 2 2h4",
  folder: "M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z",
  chart: "M3 3v16a2 2 0 0 0 2 2h16|M18 17V9|M13 17V5|M8 17v-3",
  settings: "M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z|M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0",
  user: "M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2|M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0",
  bell: "M10.268 21a2 2 0 0 0 3.464 0|M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326",
  calendar: "M8 2v4|M16 2v4|M3 10h18|M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z",
  moon: "M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z",
  plus: "M5 12h14|M12 5v14",
  help: "M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3|M12 17h.01|M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0",
  logout: "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4|m16 17 5-5-5-5|M21 12H9",
  keyboard: "M10 8h.01|M12 12h.01|M14 8h.01|M16 12h.01|M18 8h.01|M6 8h.01|M7 16h10|M8 12h.01|M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z",
  search: "m21 21-4.34-4.34|M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0",
  cloud: "M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z",
  globe: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0|M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20|M2 12h20",
} as const;

export type IconName = keyof typeof I;
export const iconPaths = (name: IconName) => I[name].split("|");

export const COMMANDS: (Command & { icon: IconName })[] = [
  { id: "home", label: "Home", hint: "Go to", icon: "home" },
  { id: "inbox", label: "Inbox", hint: "Go to", icon: "inbox" },
  { id: "files", label: "Files", hint: "Go to", icon: "folder" },
  { id: "docs", label: "Documents", hint: "Go to", icon: "file" },
  { id: "reports", label: "Reports", hint: "Go to", icon: "chart" },
  { id: "calendar", label: "Calendar", hint: "Go to", icon: "calendar" },
  { id: "notifications", label: "Notifications", hint: "Go to", icon: "bell" },
  { id: "profile", label: "Profile", hint: "Go to", icon: "user" },
  { id: "settings", label: "Settings", hint: "Go to", icon: "settings" },
  { id: "settings-theme", label: "Settings: theme", hint: "Go to", icon: "settings" },
  { id: "settings-language", label: "Settings: language", hint: "Go to", icon: "globe" },
  { id: "settings-shortcuts", label: "Settings: keyboard shortcuts", hint: "Go to", icon: "keyboard" },
  { id: "new-doc", label: "New document", hint: "Create", icon: "plus" },
  { id: "new-folder", label: "New folder", hint: "Create", icon: "plus" },
  { id: "new-event", label: "New calendar event", hint: "Create", icon: "plus" },
  { id: "dark", label: "Toggle dark mode", hint: "Action", icon: "moon" },
  { id: "search-files", label: "Search files", hint: "Action", icon: "search" },
  { id: "help", label: "Help and support", hint: "Go to", icon: "help" },
  { id: "sign-out", label: "Sign out", hint: "Action", icon: "logout" },
];

const REGION_CODES =
  "AR AU AT BE BR CA CL CN CO HR CZ DK EG EE FI FR DE GH GR HK HU IS IN ID IE IL IT JM JP KE KR LV LT LU MY MX MA NL NZ NG NO PK PE PH PL PT QA RO SA SN RS SG SK SI ZA ES SE CH TW TH TR UA AE GB US UY VN".split(" ");

const names = typeof Intl !== "undefined" && "DisplayNames" in Intl ? new Intl.DisplayNames(["en"], { type: "region" }) : null;

export type Region = { code: string; name: string };
export const REGIONS: Region[] = REGION_CODES
  .map((code) => ({ code, name: names?.of(code) ?? code }))
  .sort((a, b) => a.name.localeCompare(b.name));
